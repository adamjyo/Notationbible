<?php
/**
 * Notation Bible study groups.
 *
 * A signed-in reader can start a study group and invite others with its join code. Each member
 * chooses whether to share their notes with the group (off until they turn it on). Members who
 * share have their notes on verses shown, with their name, to the other members reading the same
 * chapter. Highlights, NoteTrees, settings and anything else stay private. Groups live on this
 * site only, beside reader accounts.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NB_Groups {

	const DB_VERSION  = '1';
	const MAX_MEMBERS = 100;
	const MAX_GROUPS  = 20; // a reader can be in this many groups

	public static function init() {
		add_action( 'plugins_loaded', array( __CLASS__, 'maybe_install' ), 11 );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function maybe_install() {
		if ( get_option( 'nb_groups_db' ) === self::DB_VERSION ) {
			return;
		}
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$c = $wpdb->get_charset_collate();
		dbDelta(
			'CREATE TABLE ' . NB_Accounts::table( 'groups' ) . " (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			code varchar(16) NOT NULL DEFAULT '',
			name varchar(100) NOT NULL DEFAULT '',
			owner bigint(20) unsigned NOT NULL,
			created datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY code (code)
			) $c;"
		);
		dbDelta(
			'CREATE TABLE ' . NB_Accounts::table( 'group_members' ) . " (
			group_id bigint(20) unsigned NOT NULL,
			reader_id bigint(20) unsigned NOT NULL,
			shares tinyint(1) NOT NULL DEFAULT 0,
			joined datetime NOT NULL,
			PRIMARY KEY  (group_id,reader_id),
			KEY reader_id (reader_id)
			) $c;"
		);
		update_option( 'nb_groups_db', self::DB_VERSION );
	}

	/* ---------- helpers ---------- */

	private static function t( $n ) {
		return NB_Accounts::table( $n );
	}

	private static function reader() {
		$r = NB_Accounts::current();
		return $r ? $r : new WP_Error( 'nb_signed_out', 'Please sign in again.', array( 'status' => 401 ) );
	}

	private static function membership( $gid, $rid ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT m.shares, g.owner, g.name, g.code FROM ' . self::t( 'group_members' ) . ' m JOIN ' . self::t( 'groups' ) . ' g ON g.id = m.group_id WHERE m.group_id = %d AND m.reader_id = %d', $gid, $rid ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL
	}

	private static function new_code() {
		global $wpdb;
		$abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		for ( $try = 0; $try < 20; $try++ ) {
			$code = '';
			for ( $i = 0; $i < 8; $i++ ) {
				$code .= $abc[ random_int( 0, strlen( $abc ) - 1 ) ];
			}
			if ( ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'groups' ) . ' WHERE code = %s', $code ) ) ) { // phpcs:ignore WordPress.DB.PreparedSQL
				return $code;
			}
		}
		return '';
	}

	private static function clean_name( $name ) {
		$name = trim( wp_strip_all_tags( (string) $name ) );
		return mb_substr( preg_replace( '/\s+/', ' ', $name ), 0, 80 );
	}

	/** A reader's account was deleted: take them out of every group, handing on or closing groups they started. */
	public static function forget( $rid ) {
		global $wpdb;
		foreach ( (array) $wpdb->get_col( $wpdb->prepare( 'SELECT group_id FROM ' . self::t( 'group_members' ) . ' WHERE reader_id = %d', $rid ) ) as $gid ) { // phpcs:ignore WordPress.DB.PreparedSQL
			self::leave_group( (int) $gid, (int) $rid );
		}
	}

	private static function leave_group( $gid, $rid ) {
		global $wpdb;
		$wpdb->delete( self::t( 'group_members' ), array( 'group_id' => $gid, 'reader_id' => $rid ) );
		$owner = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT owner FROM ' . self::t( 'groups' ) . ' WHERE id = %d', $gid ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		if ( $owner !== $rid ) {
			return;
		}
		$next = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT reader_id FROM ' . self::t( 'group_members' ) . ' WHERE group_id = %d ORDER BY joined ASC LIMIT 1', $gid ) ); // phpcs:ignore WordPress.DB.PreparedSQL
		if ( $next ) {
			$wpdb->update( self::t( 'groups' ), array( 'owner' => $next ), array( 'id' => $gid ) );
		} else {
			$wpdb->delete( self::t( 'groups' ), array( 'id' => $gid ) );
		}
	}

	/* ---------- REST ---------- */

	public static function routes() {
		$r = function ( $path, $methods, $cb ) {
			register_rest_route(
				NB_Accounts::NS,
				$path,
				array(
					'methods'             => $methods,
					'callback'            => array( __CLASS__, $cb ),
					'permission_callback' => array( 'NB_Accounts', 'guard' ),
				)
			);
		};
		$r( '/groups', 'GET', 'api_list' );
		$r( '/groups', 'POST', 'api_create' );
		$r( '/groups/join', 'POST', 'api_join' );
		$r( '/groups/(?P<id>\d+)/share', 'POST', 'api_share' );
		$r( '/groups/(?P<id>\d+)/leave', 'POST', 'api_leave' );
		$r( '/groups/(?P<id>\d+)/rename', 'POST', 'api_rename' );
		$r( '/groups/(?P<id>\d+)/remove', 'POST', 'api_remove' );
		$r( '/groups/(?P<id>\d+)/notes', 'GET', 'api_notes' );
	}

	/** The reader's groups, with who is in each. */
	public static function api_list() {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT g.id, g.name, g.code, g.owner, m.shares FROM ' . self::t( 'groups' ) . ' g JOIN ' . self::t( 'group_members' ) . ' m ON m.group_id = g.id WHERE m.reader_id = %d ORDER BY g.name', $me['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL
		$out  = array();
		foreach ( (array) $rows as $g ) {
			$members = $wpdb->get_results( $wpdb->prepare( 'SELECT r.id, r.name, m.shares FROM ' . self::t( 'group_members' ) . ' m JOIN ' . NB_Accounts::table( 'readers' ) . ' r ON r.id = m.reader_id WHERE m.group_id = %d ORDER BY m.joined', $g['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL
			$out[]   = array(
				'id'      => (int) $g['id'],
				'name'    => $g['name'],
				'code'    => $g['code'],
				'owner'   => (int) $g['owner'] === (int) $me['id'],
				'shares'  => (bool) $g['shares'],
				'members' => array_map(
					function ( $m ) use ( $g ) {
						return array( 'id' => (int) $m['id'], 'name' => $m['name'], 'shares' => (bool) $m['shares'], 'owner' => (int) $m['id'] === (int) $g['owner'] );
					},
					(array) $members
				),
			);
		}
		return array( 'groups' => $out );
	}

	public static function api_create( WP_REST_Request $req ) {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$name = self::clean_name( $req->get_param( 'name' ) );
		if ( '' === $name ) {
			return new WP_Error( 'nb_group_name', 'Give the group a name.', array( 'status' => 400 ) );
		}
		if ( (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'group_members' ) . ' WHERE reader_id = %d', $me['id'] ) ) >= self::MAX_GROUPS ) { // phpcs:ignore WordPress.DB.PreparedSQL
			return new WP_Error( 'nb_group_many', 'You are in as many groups as you can be. Leave one first.', array( 'status' => 400 ) );
		}
		$code = self::new_code();
		$now  = current_time( 'mysql', true );
		if ( ! $code || ! $wpdb->insert( self::t( 'groups' ), array( 'code' => $code, 'name' => $name, 'owner' => $me['id'], 'created' => $now ) ) ) {
			return new WP_Error( 'nb_group_fail', 'The group couldn\'t be made just now.', array( 'status' => 500 ) );
		}
		$gid = (int) $wpdb->insert_id;
		$wpdb->insert( self::t( 'group_members' ), array( 'group_id' => $gid, 'reader_id' => $me['id'], 'shares' => 1, 'joined' => $now ) );
		return array( 'id' => $gid, 'code' => $code );
	}

	public static function api_join( WP_REST_Request $req ) {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$key = 'nb_gjoin_' . $me['id'];
		if ( (int) get_transient( $key ) >= 10 ) {
			return new WP_Error( 'nb_group_slow', 'Too many tries. Wait a few minutes and try again.', array( 'status' => 429 ) );
		}
		$code = strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', (string) $req->get_param( 'code' ) ) );
		$g    = $code ? $wpdb->get_row( $wpdb->prepare( 'SELECT id, name FROM ' . self::t( 'groups' ) . ' WHERE code = %s', $code ), ARRAY_A ) : null; // phpcs:ignore WordPress.DB.PreparedSQL
		if ( ! $g ) {
			set_transient( $key, (int) get_transient( $key ) + 1, 10 * MINUTE_IN_SECONDS );
			return new WP_Error( 'nb_group_code', 'No group has that code. Check it and try again.', array( 'status' => 404 ) );
		}
		if ( self::membership( (int) $g['id'], (int) $me['id'] ) ) {
			return array( 'id' => (int) $g['id'], 'name' => $g['name'] );
		}
		if ( (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'group_members' ) . ' WHERE group_id = %d', $g['id'] ) ) >= self::MAX_MEMBERS ) { // phpcs:ignore WordPress.DB.PreparedSQL
			return new WP_Error( 'nb_group_full', 'That group is full.', array( 'status' => 400 ) );
		}
		if ( (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'group_members' ) . ' WHERE reader_id = %d', $me['id'] ) ) >= self::MAX_GROUPS ) { // phpcs:ignore WordPress.DB.PreparedSQL
			return new WP_Error( 'nb_group_many', 'You are in as many groups as you can be. Leave one first.', array( 'status' => 400 ) );
		}
		$wpdb->insert( self::t( 'group_members' ), array( 'group_id' => (int) $g['id'], 'reader_id' => $me['id'], 'shares' => 0, 'joined' => current_time( 'mysql', true ) ) );
		return array( 'id' => (int) $g['id'], 'name' => $g['name'] );
	}

	public static function api_share( WP_REST_Request $req ) {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$gid = (int) $req['id'];
		if ( ! self::membership( $gid, (int) $me['id'] ) ) {
			return new WP_Error( 'nb_group_none', 'You are not in that group.', array( 'status' => 404 ) );
		}
		$on = rest_sanitize_boolean( $req->get_param( 'on' ) );
		$wpdb->update( self::t( 'group_members' ), array( 'shares' => $on ? 1 : 0 ), array( 'group_id' => $gid, 'reader_id' => $me['id'] ) );
		return array( 'shares' => $on );
	}

	public static function api_leave( WP_REST_Request $req ) {
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		self::leave_group( (int) $req['id'], (int) $me['id'] );
		return array( 'ok' => true );
	}

	public static function api_rename( WP_REST_Request $req ) {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$m = self::membership( (int) $req['id'], (int) $me['id'] );
		if ( ! $m || (int) $m['owner'] !== (int) $me['id'] ) {
			return new WP_Error( 'nb_group_owner', 'Only the person who started the group can rename it.', array( 'status' => 403 ) );
		}
		$name = self::clean_name( $req->get_param( 'name' ) );
		if ( '' === $name ) {
			return new WP_Error( 'nb_group_name', 'Give the group a name.', array( 'status' => 400 ) );
		}
		$wpdb->update( self::t( 'groups' ), array( 'name' => $name ), array( 'id' => (int) $req['id'] ) );
		return array( 'name' => $name );
	}

	/** The person who started the group can take someone out of it. */
	public static function api_remove( WP_REST_Request $req ) {
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$gid = (int) $req['id'];
		$m   = self::membership( $gid, (int) $me['id'] );
		$who = (int) $req->get_param( 'reader' );
		if ( ! $m || (int) $m['owner'] !== (int) $me['id'] || $who === (int) $me['id'] ) {
			return new WP_Error( 'nb_group_owner', 'Only the person who started the group can take someone out.', array( 'status' => 403 ) );
		}
		self::leave_group( $gid, $who );
		return array( 'ok' => true );
	}

	/** Notes on one chapter from the other members who share, with their names. */
	public static function api_notes( WP_REST_Request $req ) {
		global $wpdb;
		$me = self::reader();
		if ( is_wp_error( $me ) ) {
			return $me;
		}
		$gid = (int) $req['id'];
		if ( ! self::membership( $gid, (int) $me['id'] ) ) {
			return new WP_Error( 'nb_group_none', 'You are not in that group.', array( 'status' => 404 ) );
		}
		$b = preg_replace( '/[^a-z0-9-]/', '', strtolower( (string) $req->get_param( 'b' ) ) );
		$c = (int) $req->get_param( 'c' );
		if ( '' === $b || $c < 1 ) {
			return new WP_Error( 'nb_group_ref', 'Which chapter?', array( 'status' => 400 ) );
		}
		$pre     = $b . '.' . $c . '.';
		$members = $wpdb->get_results( $wpdb->prepare( 'SELECT r.id, r.name FROM ' . self::t( 'group_members' ) . ' m JOIN ' . NB_Accounts::table( 'readers' ) . ' r ON r.id = m.reader_id WHERE m.group_id = %d AND m.shares = 1 AND m.reader_id <> %d', $gid, $me['id'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL
		$out     = array();
		foreach ( (array) $members as $m ) {
			$doc = NB_Accounts::get_data( (int) $m['id'] )['doc'];
			$seen = array();
			foreach ( (array) ( $doc['ann'] ?? array() ) as $a ) {
				if ( ! is_array( $a ) || ( $a['k'] ?? '' ) !== 'note' || 0 !== strpos( (string) ( $a['a'] ?? '' ), $pre ) || empty( $a['n'] ) ) {
					continue;
				}
				$g = (string) ( $a['g'] ?? '' );
				if ( isset( $seen[ $g ] ) ) {
					continue; // one entry per note, at its first verse
				}
				$seen[ $g ] = 1;
				$out[]      = array(
					'id'   => (int) $m['id'] . ':' . $g,
					'who'  => $m['name'],
					'a'    => (string) $a['a'],
					'n'    => mb_substr( (string) $a['n'], 0, 4000 ),
					'q'    => mb_substr( (string) ( $a['q'] ?? '' ), 0, 300 ),
					't'    => (int) ( $a['t'] ?? 0 ),
				);
				if ( count( $out ) > 400 ) {
					break 2;
				}
			}
		}
		return array( 'notes' => $out );
	}
}
