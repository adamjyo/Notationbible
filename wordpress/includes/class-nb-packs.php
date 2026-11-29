<?php
/**
 * Notation Bible → Study resources: Bible-version and commentary packs.
 *
 * The big commentaries are not inside the plugin (they would make every update a very large
 * download). Each is a zip on the GitHub pre-release "resources"; the site owner installs the
 * ones they want, once. A pack unzips to wp-content/uploads/notation-bible/packs/<id>/ as
 * one JSON file per Bible book plus meta.json, and the reader loads the files from there.
 *
 * Private packs: a pack zip the site owner uploads (for example a licensed Bible version for a
 * staging site behind a login). Its files live in a folder with a random name that the web server
 * is told not to serve, and the plugin hands them out at /nb-private-pack/<id>/<file>.json only
 * to logged-in WordPress users; the reader lists the pack only for them.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NB_Packs {

	const OPTION  = 'nb_packs';
	const CATALOG = 'nb_packs_catalog';
	const PRIVATE = 'nb_private_packs';
	const ROUTE   = 'nb-private-pack';

	public static function init() {
		add_action( 'init', array( __CLASS__, 'serve_private' ), 1 );
		add_action( 'admin_menu', array( __CLASS__, 'menu' ), 20 );
		add_action( 'admin_post_nb_pack', array( __CLASS__, 'handle_post' ) );
		add_action( 'wp_ajax_nb_pack', array( __CLASS__, 'handle_ajax' ) );
	}

	public static function menu() {
		add_submenu_page( 'notation-bible', 'Study resources', 'Study resources', 'manage_options', 'notation-bible-resources', array( __CLASS__, 'page' ) );
	}

	/** Where the packs' files live. */
	private static function dir( $id = '' ) {
		$u = wp_upload_dir( null, false );
		return trailingslashit( $u['basedir'] ) . 'notation-bible/packs' . ( $id ? '/' . $id : '' );
	}

	private static function url( $id ) {
		$u = wp_upload_dir( null, false );
		return set_url_scheme( trailingslashit( $u['baseurl'] ) . 'notation-bible/packs/' . $id );
	}

	private static function asset( $name ) {
		return 'https://github.com/' . NB_REPO . '/releases/download/resources/' . $name;
	}

	/* ---------- private packs ---------- */

	/** { dir: random folder name, packs: { id: meta } } */
	private static function priv() {
		$p = get_option( self::PRIVATE, array() );
		$p = is_array( $p ) ? $p : array();
		$p['packs'] = isset( $p['packs'] ) && is_array( $p['packs'] ) ? $p['packs'] : array();
		if ( empty( $p['dir'] ) || ! preg_match( '/^private-[A-Za-z0-9]{20}$/', $p['dir'] ) ) {
			$p['dir'] = 'private-' . wp_generate_password( 20, false );
			update_option( self::PRIVATE, $p, false ); // the folder name must stay the same from now on
		}
		return $p;
	}

	private static function priv_dir( $id = '' ) {
		$u = wp_upload_dir( null, false );
		return trailingslashit( $u['basedir'] ) . 'notation-bible/' . self::priv()['dir'] . ( $id ? '/' . $id : '' );
	}

	/** The web server must not hand these files out directly (Apache/LiteSpeed read .htaccess; the folder name is random for the rest). */
	private static function guard( $dir ) {
		wp_mkdir_p( $dir );
		if ( ! file_exists( $dir . '/.htaccess' ) ) {
			file_put_contents( $dir . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}
		if ( ! file_exists( $dir . '/index.php' ) ) {
			file_put_contents( $dir . '/index.php', "<?php // Silence.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}
	}

	/**
	 * Keep only a pack's own files: <book>.json at the top, and for big packs split by chapter,
	 * <book>/<chapter>.json. Everything else in the unzipped folder is deleted.
	 */
	private static function clean( $src ) {
		global $wp_filesystem;
		foreach ( (array) scandir( $src ) as $f ) {
			if ( '.' === $f || '..' === $f ) {
				continue;
			}
			$path = $src . '/' . $f;
			if ( is_dir( $path ) && preg_match( '/^[a-z0-9-]+$/', $f ) ) {
				foreach ( (array) scandir( $path ) as $g ) {
					if ( '.' !== $g && '..' !== $g && ! preg_match( '/^\d{1,3}\.json$/', $g ) ) {
						$wp_filesystem->delete( $path . '/' . $g, true );
					}
				}
			} elseif ( is_dir( $path ) || ! preg_match( '/^[a-z0-9-]+\.json$/', $f ) ) {
				$wp_filesystem->delete( $path, true );
			}
		}
	}

	/** Serve /nb-private-pack/<id>/<file>.json to logged-in users only. */
	public static function serve_private() {
		$path = (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '', PHP_URL_PATH ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- matched against a strict pattern below
		$base = (string) wp_parse_url( home_url( '/' . self::ROUTE . '/' ), PHP_URL_PATH );
		if ( 0 !== strpos( $path, $base ) ) {
			return;
		}
		nocache_headers();
		if ( ! preg_match( '#^([a-z0-9-]+)/([a-z0-9-]+(?:/\d{1,3})?)\.json$#', substr( $path, strlen( $base ) ), $m ) ) {
			status_header( 404 );
			exit;
		}
		if ( ! is_user_logged_in() ) {
			status_header( 403 );
			exit;
		}
		$p    = self::priv();
		$file = self::priv_dir( $m[1] ) . '/' . $m[2] . '.json';
		if ( ! isset( $p['packs'][ $m[1] ] ) || ! is_readable( $file ) ) {
			status_header( 404 );
			exit;
		}
		status_header( 200 );
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Cache-Control: private, no-store' );
		header( 'X-Robots-Tag: noindex' );
		readfile( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit;
	}

	/** Unpack an uploaded pack zip into the private folder. */
	private static function upload_private() {
		if ( empty( $_FILES['pack']['tmp_name'] ) || ! is_uploaded_file( $_FILES['pack']['tmp_name'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification, WordPress.Security.ValidatedSanitizedInput
			$err = isset( $_FILES['pack']['error'] ) ? (int) $_FILES['pack']['error'] : 0; // phpcs:ignore WordPress.Security.NonceVerification
			return new WP_Error( 'nb_pack', in_array( $err, array( UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE ), true ) ? 'The file is larger than this server accepts for uploads (upload_max_filesize).' : 'Choose a pack .zip file to upload.' );
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		global $wp_filesystem;
		if ( ! WP_Filesystem() ) {
			return new WP_Error( 'nb_pack', 'WordPress cannot write to the uploads folder.' );
		}
		$root = self::priv_dir();
		self::guard( $root );
		$stage = $root . '/.upload-' . wp_generate_password( 6, false );
		$res   = unzip_file( $_FILES['pack']['tmp_name'], $stage ); // phpcs:ignore WordPress.Security.NonceVerification, WordPress.Security.ValidatedSanitizedInput
		if ( is_wp_error( $res ) ) {
			$wp_filesystem->delete( $stage, true );
			return $res;
		}
		// the files may sit at the top of the zip or in one folder
		$src = $stage;
		if ( ! is_readable( $src . '/meta.json' ) ) {
			foreach ( (array) glob( $stage . '/*/meta.json' ) as $m ) {
				$src = dirname( $m );
				break;
			}
		}
		$meta = is_readable( $src . '/meta.json' ) ? json_decode( (string) file_get_contents( $src . '/meta.json' ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions
		$id   = is_array( $meta ) ? (string) ( $meta['id'] ?? '' ) : '';
		if ( ! preg_match( '/^[a-z0-9-]+$/', $id ) || empty( $meta['books'] ) ) {
			$wp_filesystem->delete( $stage, true );
			return new WP_Error( 'nb_pack', 'That zip is not a Notation Bible pack (no meta.json with an id and books).' );
		}
		self::clean( $src );
		$dest = self::priv_dir( $id );
		if ( is_dir( $dest ) ) {
			$wp_filesystem->delete( $dest, true );
		}
		$ok = $wp_filesystem->move( $src, $dest, true );
		$wp_filesystem->delete( $stage, true );
		if ( ! $ok ) {
			return new WP_Error( 'nb_pack', 'Could not move the pack into place.' );
		}
		$p                 = self::priv();
		$p['packs'][ $id ] = $meta;
		update_option( self::PRIVATE, $p, false );
		return $id;
	}

	private static function remove_private( $id ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		global $wp_filesystem;
		if ( WP_Filesystem() && is_dir( self::priv_dir( $id ) ) ) {
			$wp_filesystem->delete( self::priv_dir( $id ), true );
		}
		$p = self::priv();
		unset( $p['packs'][ $id ] );
		update_option( self::PRIVATE, $p, false );
		return true;
	}

	/** Installed packs: id => meta (from the pack's meta.json). */
	public static function installed() {
		$p = get_option( self::OPTION, array() );
		return is_array( $p ) ? $p : array();
	}

	/** The packs on offer, from packs.json on the "resources" pre-release (cached 12 hours). */
	public static function catalog( $fresh = false ) {
		$c = get_transient( self::CATALOG );
		if ( $fresh || ! is_array( $c ) ) {
			$r = wp_remote_get( self::asset( 'packs.json' ), array( 'timeout' => 20, 'headers' => array( 'User-Agent' => 'NotationBible/' . NB_VERSION ) ) );
			$c = is_wp_error( $r ) || 200 !== wp_remote_retrieve_response_code( $r ) ? null : json_decode( wp_remote_retrieve_body( $r ), true );
			if ( is_array( $c ) ) {
				set_transient( self::CATALOG, $c, 12 * HOUR_IN_SECONDS );
			} else {
				return array();
			}
		}
		$out = array();
		foreach ( $c as $p ) {
			if ( is_array( $p ) && ! empty( $p['id'] ) && preg_match( '/^[a-z0-9-]+$/', $p['id'] ) ) {
				$out[ $p['id'] ] = $p;
			}
		}
		return $out;
	}

	/** What the reader needs to know about the installed packs (passed as NB_CONFIG.packs). */
	public static function for_reader() {
		$out = array();
		foreach ( self::installed() as $id => $m ) {
			if ( ! is_dir( self::dir( $id ) ) ) {
				continue;
			}
			$row = array( 'url' => self::url( $id ) );
			foreach ( array( 'id', 'kind', 'name', 'short', 'abbr', 'about', 'license', 'credit', 'books', 'split' ) as $k ) {
				if ( isset( $m[ $k ] ) ) {
					$row[ $k ] = $m[ $k ];
				}
			}
			$out[] = $row;
		}
		// private packs: only for logged-in users, read through the plugin
		if ( is_user_logged_in() ) {
			foreach ( self::priv()['packs'] as $id => $m ) {
				$row = array( 'url' => home_url( '/' . self::ROUTE . '/' . $id ), 'private' => true );
				foreach ( array( 'id', 'kind', 'name', 'short', 'abbr', 'about', 'license', 'credit', 'books', 'strongs', 'split' ) as $k ) {
					if ( isset( $m[ $k ] ) ) {
						$row[ $k ] = $m[ $k ];
					}
				}
				$out[] = $row;
			}
		}
		// the order the catalogue lists them in
		$order = array_keys( self::catalog() );
		usort(
			$out,
			function ( $a, $b ) use ( $order ) {
				$x = array_search( $a['id'], $order, true );
				$y = array_search( $b['id'], $order, true );
				return ( false === $x ? 99 : $x ) - ( false === $y ? 99 : $y );
			}
		);
		return $out;
	}

	/** Download and unpack one pack. Returns true or a WP_Error. */
	public static function install( $id ) {
		$cat = self::catalog();
		if ( ! isset( $cat[ $id ] ) ) {
			return new WP_Error( 'nb_pack', 'That pack is not in the catalogue.' );
		}
		if ( function_exists( 'set_time_limit' ) ) {
			@set_time_limit( 300 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		$tmp = download_url( self::asset( $id . '.zip' ), 280 );
		if ( is_wp_error( $tmp ) ) {
			return $tmp;
		}
		global $wp_filesystem;
		if ( ! WP_Filesystem() ) {
			wp_delete_file( $tmp );
			return new WP_Error( 'nb_pack', 'WordPress cannot write to the uploads folder.' );
		}
		$root = self::dir();
		wp_mkdir_p( $root );
		$stage = $root . '/.' . $id . '-' . wp_generate_password( 6, false );
		$res   = unzip_file( $tmp, $stage );
		wp_delete_file( $tmp );
		if ( is_wp_error( $res ) ) {
			$wp_filesystem->delete( $stage, true );
			return $res;
		}
		$src  = $stage . '/' . $id;
		$meta = is_readable( $src . '/meta.json' ) ? json_decode( (string) file_get_contents( $src . '/meta.json' ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions
		if ( ! is_array( $meta ) || ( $meta['id'] ?? '' ) !== $id ) {
			$wp_filesystem->delete( $stage, true );
			return new WP_Error( 'nb_pack', 'The download was not a Notation Bible pack.' );
		}
		self::clean( $src ); // keep only the pack's own JSON files
		$dest = self::dir( $id );
		if ( is_dir( $dest ) ) {
			$wp_filesystem->delete( $dest, true );
		}
		$ok = $wp_filesystem->move( $src, $dest, true );
		$wp_filesystem->delete( $stage, true );
		if ( ! $ok ) {
			return new WP_Error( 'nb_pack', 'Could not move the pack into place.' );
		}
		$all        = self::installed();
		$all[ $id ] = $meta;
		update_option( self::OPTION, $all, false );
		return true;
	}

	public static function remove( $id ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		global $wp_filesystem;
		if ( WP_Filesystem() && is_dir( self::dir( $id ) ) ) {
			$wp_filesystem->delete( self::dir( $id ), true );
		}
		$all = self::installed();
		unset( $all[ $id ] );
		update_option( self::OPTION, $all, false );
		return true;
	}

	/** Remove every pack (plugin deleted). */
	public static function remove_all() {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		global $wp_filesystem;
		if ( WP_Filesystem() && is_dir( self::dir() ) ) {
			$wp_filesystem->delete( self::dir(), true );
		}
		if ( WP_Filesystem() && is_dir( self::priv_dir() ) ) {
			$wp_filesystem->delete( self::priv_dir(), true );
		}
		delete_option( self::PRIVATE );
		delete_option( self::OPTION );
		delete_transient( self::CATALOG );
	}

	private static function run( $op, $id ) {
		if ( ! preg_match( '/^[a-z0-9-]+$/', $id ) ) {
			return new WP_Error( 'nb_pack', 'Unknown pack.' );
		}
		return 'remove' === $op ? self::remove( $id ) : self::install( $id );
	}

	public static function handle_post() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to do that.', 'notation-bible' ) );
		}
		check_admin_referer( 'nb_pack' );
		$op  = sanitize_key( wp_unslash( $_POST['op'] ?? '' ) );
		$id  = sanitize_key( wp_unslash( $_POST['id'] ?? '' ) );
		$msg = '';
		if ( 'refresh' === $op ) {
			self::catalog( true );
			$msg = 'refreshed';
		} elseif ( 'upload' === $op ) {
			$r   = self::upload_private();
			$msg = is_wp_error( $r ) ? 'error:' . $r->get_error_message() : 'uploaded:' . $r;
		} elseif ( 'remove_private' === $op ) {
			self::remove_private( $id );
			$msg = 'removed:' . $id;
		} else {
			$r   = self::run( $op, $id );
			$msg = is_wp_error( $r ) ? 'error:' . $r->get_error_message() : $op . ':' . $id;
		}
		wp_safe_redirect( add_query_arg( 'nb_msg', rawurlencode( $msg ), admin_url( 'admin.php?page=notation-bible-resources' ) ) );
		exit;
	}

	public static function handle_ajax() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( 'You are not allowed to do that.', 403 );
		}
		check_ajax_referer( 'nb_pack' );
		$r = self::run( sanitize_key( wp_unslash( $_POST['op'] ?? '' ) ), sanitize_key( wp_unslash( $_POST['id'] ?? '' ) ) );
		if ( is_wp_error( $r ) ) {
			wp_send_json_error( $r->get_error_message() );
		}
		wp_send_json_success();
	}

	public static function page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$cat  = self::catalog();
		$have = self::installed();
		$msg  = isset( $_GET['nb_msg'] ) ? sanitize_text_field( wp_unslash( $_GET['nb_msg'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		$mb   = function ( $b ) {
			return $b ? number_format_i18n( $b / 1048576, 1 ) . ' MB' : '';
		};
		?>
		<div class="wrap" id="nb-packs">
			<h1>Study resources</h1>
			<?php if ( 0 === strpos( $msg, 'error:' ) ) : ?>
				<div class="notice notice-error"><p><?php echo esc_html( substr( $msg, 6 ) ); ?></p></div>
			<?php elseif ( $msg ) : ?>
				<div class="notice notice-success is-dismissible"><p>Done.</p></div>
			<?php endif; ?>
			<p>Readers add these Bible versions and commentaries to their own library from <strong>Resources</strong> in the reader's menu. Without anything installed here, a reader's copy is read from GitHub. <strong>Optional:</strong> install packs here to serve them from this site instead (faster, and readers' browsers then never contact GitHub). Installed packs are stored in <code><?php echo esc_html( str_replace( ABSPATH, '', self::dir() ) ); ?></code>.</p>
			<p>Included with the plugin itself: Jamieson-Fausset-Brown, the Treasury of Scripture Knowledge cross references and Spurgeon's Morning and Evening.</p>
			<?php if ( ! $cat ) : ?>
				<div class="notice notice-warning inline"><p>Could not read the list of packs from GitHub. Check that this site can reach github.com, then try again.</p></div>
			<?php else : ?>
				<p><button type="button" class="button button-primary" id="nb-install-all">Install all</button> <span id="nb-status" style="margin-left:8px"></span></p>
				<table class="widefat striped" style="max-width:980px">
					<thead><tr><th>Commentary</th><th>Books</th><th>Download</th><th>Licence</th><th style="width:210px"></th></tr></thead>
					<tbody>
					<?php foreach ( $cat as $id => $p ) : ?>
						<?php
						$on    = isset( $have[ $id ] );
						$stale = $on && ( $have[ $id ]['built'] ?? '' ) !== ( $p['built'] ?? '' );
						?>
						<tr data-id="<?php echo esc_attr( $id ); ?>" data-on="<?php echo $on ? '1' : '0'; ?>">
							<td><strong><?php echo esc_html( $p['name'] ?? $id ); ?></strong><br><span class="description"><?php echo esc_html( $p['about'] ?? '' ); ?></span></td>
							<td><?php echo esc_html( count( (array) ( $p['books'] ?? array() ) ) ); ?></td>
							<td><?php echo esc_html( $mb( $p['zip_bytes'] ?? 0 ) ); ?></td>
							<td><?php echo esc_html( $p['license'] ?? '' ); ?></td>
							<td>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:inline">
									<?php wp_nonce_field( 'nb_pack' ); ?>
									<input type="hidden" name="action" value="nb_pack"><input type="hidden" name="id" value="<?php echo esc_attr( $id ); ?>">
									<?php if ( $on ) : ?>
										<span class="nb-state" style="color:#0a7d22;margin-right:8px">Installed</span>
										<?php if ( $stale ) : ?><button class="button" name="op" value="install">Update</button><?php endif; ?>
										<button class="button-link-delete button-link" name="op" value="remove">Remove</button>
									<?php else : ?>
										<span class="nb-state" style="margin-right:8px"></span>
										<button class="button" name="op" value="install">Install</button>
									<?php endif; ?>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin-top:12px">
					<?php wp_nonce_field( 'nb_pack' ); ?><input type="hidden" name="action" value="nb_pack">
					<button class="button" name="op" value="refresh">Check for new packs</button>
				</form>
				<script>
				(function () {
					var btn = document.getElementById('nb-install-all'), st = document.getElementById('nb-status');
					btn.addEventListener('click', async function () {
						var rows = [].slice.call(document.querySelectorAll('#nb-packs tr[data-on="0"]'));
						if (!rows.length) { st.textContent = 'Everything is installed.'; return; }
						btn.disabled = true; var failed = 0;
						for (var i = 0; i < rows.length; i++) {
							var r = rows[i], cell = r.querySelector('.nb-state');
							st.textContent = 'Installing ' + (i + 1) + ' of ' + rows.length + '…'; cell.textContent = 'Installing…';
							var f = new FormData(); f.append('action', 'nb_pack'); f.append('op', 'install'); f.append('id', r.dataset.id);
							f.append('_ajax_nonce', <?php echo wp_json_encode( wp_create_nonce( 'nb_pack' ) ); ?>);
							try {
								var res = await fetch(<?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>, { method: 'POST', body: f, credentials: 'same-origin' });
								var j = await res.json();
								if (j && j.success) { cell.textContent = 'Installed'; cell.style.color = '#0a7d22'; r.dataset.on = '1'; var b = r.querySelector('button[value=install]'); if (b) b.remove(); }
								else { failed++; cell.textContent = (j && j.data) || 'Failed'; cell.style.color = '#b32d2e'; }
							} catch (e) { failed++; cell.textContent = 'Failed'; cell.style.color = '#b32d2e'; }
						}
						st.textContent = failed ? failed + ' could not be installed.' : 'All installed.';
						btn.disabled = false;
						if (!failed) setTimeout(function () { location.reload(); }, 800);
					});
				})();
				</script>
			<?php endif; ?>

			<h2 style="margin-top:32px">Private packs</h2>
			<p>Upload a pack <code>.zip</code> that only <strong>logged-in WordPress users</strong> can read, for example a licensed Bible version on a staging site behind a login. Its files are stored in a hidden folder and handed out by the plugin only to logged-in users; the reader lists it only for them. Don't use this on a public site for text you don't have the right to publish: anyone you let log in can read it.</p>
			<?php $priv = self::priv()['packs']; ?>
			<?php if ( $priv ) : ?>
				<table class="widefat striped" style="max-width:980px;margin-bottom:12px">
					<thead><tr><th>Private pack</th><th>Books</th><th>Licence</th><th style="width:120px"></th></tr></thead>
					<tbody>
					<?php foreach ( $priv as $id => $p ) : ?>
						<tr>
							<td><strong><?php echo esc_html( $p['name'] ?? $id ); ?></strong> <code><?php echo esc_html( $id ); ?></code><br><span class="description"><?php echo esc_html( $p['about'] ?? '' ); ?></span></td>
							<td><?php echo esc_html( count( (array) ( $p['books'] ?? array() ) ) ); ?></td>
							<td><?php echo esc_html( $p['license'] ?? '' ); ?></td>
							<td>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
									<?php wp_nonce_field( 'nb_pack' ); ?>
									<input type="hidden" name="action" value="nb_pack"><input type="hidden" name="id" value="<?php echo esc_attr( $id ); ?>">
									<button class="button-link-delete button-link" name="op" value="remove_private">Remove</button>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
			<?php endif; ?>
			<form method="post" enctype="multipart/form-data" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<?php wp_nonce_field( 'nb_pack' ); ?><input type="hidden" name="action" value="nb_pack">
				<input type="file" name="pack" accept=".zip,application/zip" required>
				<button class="button" name="op" value="upload">Upload private pack</button>
				<span class="description" style="margin-left:8px">Largest upload this server accepts: <?php echo esc_html( size_format( wp_max_upload_size() ) ); ?>.</span>
			</form>
		</div>
		<?php
	}
}
