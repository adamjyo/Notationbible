<?php
/**
 * Import from Gutenberg: the reader searches Project Gutenberg's catalogue and imports a book as an ePub,
 * which the app turns into a book to read and mark up. Browsers can't download from gutenberg.org
 * themselves (it doesn't allow other sites to), so this site fetches for them:
 *   GET notationbible/v1/gutenberg/search?q=…   books matching the words, from Gutenberg's own catalogue
 *   GET notationbible/v1/gutenberg/book/<n>      that book's ePub
 * The catalogue (refreshed weekly) and each ePub fetched are kept in uploads/notation-bible/gutenberg/,
 * so Gutenberg is asked for each book only once. Its official mirrors are tried when it is busy.
 *
 * @package NotationBible
 */

defined( 'ABSPATH' ) || exit;

class NB_Gutenberg {

	const HOSTS    = array( 'https://www.gutenberg.org', 'https://gutenberg.pglaf.org', 'https://aleph.gutenberg.org' );
	const MAX_BYTES = 41943040; // 40 MB

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function base_url() {
		return esc_url_raw( rest_url( NB_Accounts::NS . '/gutenberg/' ) );
	}

	public static function routes() {
		register_rest_route( NB_Accounts::NS, '/gutenberg/search', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'search' ), 'permission_callback' => '__return_true' ) );
		register_rest_route( NB_Accounts::NS, '/gutenberg/book/(?P<n>\d{1,6})', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'book' ), 'permission_callback' => '__return_true' ) );
	}

	private static function dir() {
		$up  = wp_upload_dir();
		$dir = trailingslashit( $up['basedir'] ) . 'notation-bible/gutenberg/';
		if ( ! is_dir( $dir ) ) {
			wp_mkdir_p( $dir );
			file_put_contents( $dir . 'index.html', '' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}
		return $dir;
	}

	/** Fetch the first of the URLs that answers, into $path. */
	private static function fetch( $urls, $path, $max = self::MAX_BYTES ) {
		foreach ( $urls as $u ) {
			$res = wp_remote_get( $u, array( 'timeout' => 60, 'redirection' => 3, 'user-agent' => 'NotationBible/' . NB_VERSION . ' (' . home_url() . ')', 'stream' => true, 'filename' => $path . '.part', 'limit_response_size' => $max ) );
			if ( ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res ) && file_exists( $path . '.part' ) && filesize( $path . '.part' ) > 0 ) {
				rename( $path . '.part', $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions
				return true;
			}
			if ( file_exists( $path . '.part' ) ) {
				wp_delete_file( $path . '.part' );
			}
		}
		return false;
	}

	/** Gutenberg's catalogue (CSV), refreshed weekly. */
	private static function catalogue() {
		$path = self::dir() . 'pg_catalog.csv';
		if ( ! file_exists( $path ) || filemtime( $path ) < time() - WEEK_IN_SECONDS ) {
			$urls = array_map( function ( $h ) { return $h . '/cache/epub/feeds/pg_catalog.csv'; }, self::HOSTS );
			self::fetch( $urls, $path, 104857600 );
		}
		return file_exists( $path ) ? $path : '';
	}

	public static function search( WP_REST_Request $req ) {
		$q = strtolower( trim( sanitize_text_field( (string) $req->get_param( 'q' ) ) ) );
		if ( strlen( $q ) < 2 ) {
			return array( 'results' => array() );
		}
		$key = 'nb_gt_' . md5( $q );
		$hit = get_transient( $key );
		if ( false !== $hit ) {
			return $hit;
		}
		$cat = self::catalogue();
		if ( ! $cat ) {
			return new WP_Error( 'nb_gt_down', 'Project Gutenberg could not be reached just now. Try again later.', array( 'status' => 503 ) );
		}
		$words = array_filter( preg_split( '/\s+/', $q ) );
		$found = array();
		$fh    = fopen( $cat, 'r' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		$head  = fgetcsv( $fh );
		$col   = array_flip( (array) $head );
		while ( ( $row = fgetcsv( $fh ) ) !== false ) {
			if ( 'Text' !== ( $row[ $col['Type'] ] ?? '' ) || 'en' !== ( $row[ $col['Language'] ] ?? '' ) ) {
				continue;
			}
			$title  = (string) $row[ $col['Title'] ];
			$author = (string) $row[ $col['Authors'] ];
			$hay    = strtolower( $title . ' ' . $author );
			foreach ( $words as $w ) {
				if ( false === strpos( $hay, $w ) ) {
					continue 2;
				}
			}
			$t       = strtolower( $title );
			$found[] = array(
				'id'     => (int) $row[ $col['Text#'] ],
				'title'  => trim( preg_replace( '/\s+/', ' ', strtok( $title, "\n" ) ) ),
				'author' => self::person( explode( ';', $author )[0] ),
				'subj'   => trim( explode( ';', (string) ( $row[ $col['Subjects'] ] ?? '' ) )[0] ),
				'score'  => ( 0 === strpos( $t, $q ) ? 0 : ( false !== strpos( $t, $q ) ? 1 : 2 ) ) * 1000 + strlen( $title ),
			);
		}
		fclose( $fh ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		usort( $found, function ( $a, $b ) { return $a['score'] <=> $b['score']; } );
		$out = array( 'results' => array_map( function ( $r ) { unset( $r['score'] ); return $r; }, array_slice( $found, 0, 40 ) ), 'total' => count( $found ) );
		set_transient( $key, $out, DAY_IN_SECONDS );
		return $out;
	}

	/** 'Spurgeon, C. H. (Charles Haddon), 1834-1892' -> 'C. H. Spurgeon' */
	private static function person( $a ) {
		$a = trim( preg_replace( '/\s*\([^)]*\)|,?\s*\d{3,4}\??-\d{0,4}\??|\s*\[[^\]]*\]/', '', $a ) );
		$p = array_map( 'trim', explode( ',', $a ) );
		return 2 === count( $p ) && '' !== $p[1] ? $p[1] . ' ' . $p[0] : $a;
	}

	public static function book( WP_REST_Request $req ) {
		$n    = (int) $req['n'];
		$path = self::dir() . $n . '.epub';
		if ( ! file_exists( $path ) ) {
			$urls = array();
			foreach ( self::HOSTS as $h ) {
				$urls[] = "$h/cache/epub/$n/pg$n-images-3.epub";
				$urls[] = "$h/cache/epub/$n/pg$n-images.epub";
				$urls[] = "$h/cache/epub/$n/pg$n.epub";
			}
			if ( ! self::fetch( $urls, $path ) ) {
				return new WP_Error( 'nb_gt_book', 'That book could not be fetched from Project Gutenberg just now. Try again later.', array( 'status' => 502 ) );
			}
		}
		header( 'Content-Type: application/epub+zip' );
		header( 'Content-Length: ' . filesize( $path ) );
		header( 'Cache-Control: public, max-age=2592000' );
		readfile( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		exit;
	}
}
