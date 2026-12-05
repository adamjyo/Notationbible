<?php
/**
 * Serves the reader as a full page at /<slug>/ and embeds it with [notation_bible].
 *
 * The reader is the same static app as the web version (app/index.html, app.js,
 * books.js, styles.css and app/data/). The page is printed without the theme so
 * theme CSS cannot clash with it; the Bible data is fetched straight from the
 * plugin folder as static files.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class NB_Reader {

	const QUERY_VAR = 'notation_bible';

	public static function init() {
		add_action( 'init', array( __CLASS__, 'add_rewrite' ) );
		add_filter( 'query_vars', array( __CLASS__, 'query_vars' ) );
		add_action( 'template_redirect', array( __CLASS__, 'maybe_serve' ), 0 );
		add_action( 'init', array( __CLASS__, 'maybe_serve_worker' ), 1 );
		add_action( 'init', array( __CLASS__, 'maybe_serve_manifest' ), 1 );
		add_shortcode( 'notation_bible', array( __CLASS__, 'shortcode' ) );
		add_action( 'init', array( __CLASS__, 'decide_home' ), 5 );
	}

	/** Saved settings merged with defaults. */
	public static function settings() {
		$saved = get_option( 'nb_settings', array() );
		return wp_parse_args(
			is_array( $saved ) ? $saved : array(),
			array(
				'slug'        => 'bible',
				'start'       => 'John 1',
				'home'        => 0,
				'title'       => 'NotationBible.Com',
				'token'       => '',
				'accounts'    => 1,
				'signups'     => 1,
				'delete_data' => 0,
			)
		);
	}

	/** What the browser tab shows. */
	public static function tab_title() {
		$t = trim( (string) self::settings()['title'] );
		return '' === $t ? 'NotationBible.Com' : $t;
	}

	/** True when the Bible is the site's home page. */
	public static function is_home_page() {
		return ! empty( self::settings()['home'] );
	}

	/**
	 * Decided once per site: if the home page is still WordPress's empty default
	 * (latest posts, with no more than the sample post), the Bible becomes the home
	 * page. A site that already has a home page keeps it until the setting is turned on.
	 */
	public static function decide_home() {
		$saved = get_option( 'nb_settings', array() );
		$saved = is_array( $saved ) ? $saved : array();
		if ( array_key_exists( 'home', $saved ) ) {
			return;
		}
		$posts = wp_count_posts( 'post' );
		$empty = 'posts' === get_option( 'show_on_front' ) && ( isset( $posts->publish ) ? (int) $posts->publish : 0 ) <= 1;
		$saved['home'] = $empty ? 1 : 0;
		update_option( 'nb_settings', $saved );
	}

	/** Is this request for the site's home address (not a search, feed, page 2 and so on)? */
	private static function is_home_request() {
		if ( is_admin() || ! ( is_front_page() || is_home() ) || is_search() || is_feed() || is_paged() || is_preview() ) {
			return false;
		}
		$path = wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/', PHP_URL_PATH );
		$home = wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		return trailingslashit( (string) $path ) === trailingslashit( (string) ( $home ? $home : '/' ) );
	}

	public static function slug() {
		$slug = sanitize_title( self::settings()['slug'] );
		return '' === $slug ? 'bible' : $slug;
	}

	/** Public URL of the full-page reader. */
	public static function page_url() {
		if ( self::is_home_page() ) {
			return home_url( '/' );
		}
		if ( get_option( 'permalink_structure' ) ) {
			return home_url( user_trailingslashit( self::slug() ) );
		}
		return add_query_arg( self::QUERY_VAR, '1', home_url( '/' ) );
	}

	public static function add_rewrite() {
		add_rewrite_rule( '^' . preg_quote( self::slug(), '/' ) . '/?$', 'index.php?' . self::QUERY_VAR . '=1', 'top' );
		if ( get_option( 'nb_flush_rewrite' ) ) {
			delete_option( 'nb_flush_rewrite' );
			flush_rewrite_rules( false );
		}
	}

	public static function query_vars( $vars ) {
		$vars[] = self::QUERY_VAR;
		return $vars;
	}

	public static function activate() {
		self::add_rewrite();
		flush_rewrite_rules( false );
		NB_Accounts::maybe_install();
		// Turn on automatic updates the first time the plugin is activated.
		if ( ! get_option( 'nb_auto_update_set' ) ) {
			NB_Updater::set_auto_update( true );
			update_option( 'nb_auto_update_set', 1 );
		}
	}

	public static function deactivate() {
		flush_rewrite_rules( false );
		wp_clear_scheduled_hook( 'nb_cleanup_sessions' );
	}

	public static function maybe_serve() {
		$at_slug = (bool) get_query_var( self::QUERY_VAR );
		if ( $at_slug && self::is_home_page() ) {
			// The Bible lives at the home page now; send old /bible/ links there.
			$args = array_filter( array_diff_key( wp_unslash( $_GET ), array( self::QUERY_VAR => 1 ) ), 'is_scalar' ); // phpcs:ignore WordPress.Security.NonceVerification
			wp_safe_redirect( add_query_arg( array_map( 'rawurlencode', $args ), home_url( '/' ) ), 302 );
			exit;
		}
		if ( ! $at_slug && ! ( self::is_home_page() && self::is_home_request() ) ) {
			return;
		}
		// Notes made without an account are kept by the browser per address, and
		// www.example.com and example.com count as two different addresses. Always show
		// the reader at the site's own address so notes never seem to vanish.
		$home   = wp_parse_url( home_url( '/' ) );
		$want   = strtolower( ( $home['host'] ?? '' ) . ( isset( $home['port'] ) ? ':' . $home['port'] : '' ) );
		$asked  = strtolower( sanitize_text_field( wp_unslash( $_SERVER['HTTP_HOST'] ?? '' ) ) );
		if ( $want && $asked && $want !== $asked ) {
			wp_redirect( ( $home['scheme'] ?? 'https' ) . '://' . $want . esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ?? '/' ) ), 301 ); // phpcs:ignore WordPress.Security.SafeRedirect -- same site, its own address
			exit;
		}
		status_header( 200 );
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		nocache_headers();
		header( 'Content-Type: text/html; charset=utf-8' );
		echo self::page_html(); // phpcs:ignore WordPress.Security.EscapeOutput -- full document built from the bundled app.
		exit;
	}

	/** Offline reading: the service worker, served from the site's root so it can look after the reader page. */
	public static function worker_url() {
		return add_query_arg(
			array(
				'nb_sw' => '1',
				'v'     => rawurlencode( NB_VERSION ),
				'base'  => rawurlencode( NB_URL . 'app/' ),
				'page'  => rawurlencode( self::page_url() ),
			),
			home_url( '/' )
		);
	}

	public static function maybe_serve_worker() {
		if ( empty( $_GET['nb_sw'] ) || is_admin() ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$js = file_get_contents( NB_DIR . 'app/sw.js' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		if ( false === $js ) {
			status_header( 404 );
			exit;
		}
		$scope = wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		status_header( 200 );
		header( 'Content-Type: application/javascript; charset=utf-8' );
		header( 'Service-Worker-Allowed: ' . ( $scope ? $scope : '/' ) );
		header( 'Cache-Control: no-cache, max-age=0' );
		header( 'X-Content-Type-Options: nosniff' );
		echo $js; // phpcs:ignore WordPress.Security.EscapeOutput -- the plugin's own script file.
		exit;
	}

	/**
	 * The home-screen app's manifest, made for this site: it opens the reader page full screen
	 * (no browser bar), under the site's own name.
	 */
	public static function manifest_url() {
		return add_query_arg( array( 'nb_manifest' => '1', 'v' => rawurlencode( NB_VERSION ) ), home_url( '/' ) );
	}

	public static function maybe_serve_manifest() {
		if ( empty( $_GET['nb_manifest'] ) || is_admin() ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$base  = NB_URL . 'app/';
		$ver   = rawurlencode( NB_VERSION );
		$scope = wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		$name  = self::tab_title();
		$m     = array(
			'id'               => self::page_url(),
			'name'             => $name,
			'short_name'       => mb_strlen( $name ) > 14 ? 'Notation Bible' : $name,
			'start_url'        => self::page_url(),
			'scope'            => $scope ? $scope : '/',
			'display'          => 'standalone',
			'display_override' => array( 'standalone', 'minimal-ui' ),
			'orientation'      => 'any',
			'background_color' => '#141414',
			'theme_color'      => '#141414',
			'icons'            => array(
				array( 'src' => $base . 'icon-192.png?ver=' . $ver, 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any' ),
				array( 'src' => $base . 'icon-512.png?ver=' . $ver, 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any' ),
				array( 'src' => $base . 'icon.svg?ver=' . $ver, 'sizes' => 'any', 'type' => 'image/svg+xml' ),
			),
		);
		status_header( 200 );
		header( 'Content-Type: application/manifest+json; charset=utf-8' );
		header( 'Cache-Control: public, max-age=3600' );
		echo wp_json_encode( $m, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ); // phpcs:ignore WordPress.Security.EscapeOutput
		exit;
	}

	/** The app's index.html with asset URLs pointed at the plugin folder. */
	public static function page_html() {
		$html = file_get_contents( NB_DIR . 'app/index.html' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		if ( false === $html ) {
			return '<!doctype html><title>Notation Bible</title><p>Notation Bible could not find its files. Reinstall the plugin.</p>';
		}
		$base = NB_URL . 'app/';
		$ver  = rawurlencode( NB_VERSION );
		$cfg  = array(
			'start'    => self::settings()['start'],
			'site'     => get_bloginfo( 'name' ),
			'title'    => self::tab_title(),
			'api'      => NB_Accounts::enabled() ? esc_url_raw( rest_url( NB_Accounts::NS . '/' ) ) : '',
			'signups'  => NB_Accounts::signups_open(),
			'packs'    => NB_Packs::for_reader(),
			'gutenberg' => NB_Gutenberg::base_url(),
			'sw'        => self::worker_url(),
			'swScope'   => ( wp_parse_url( home_url( '/' ), PHP_URL_PATH ) ? wp_parse_url( home_url( '/' ), PHP_URL_PATH ) : '/' ),
		);

		$html = str_replace( 'href="styles.css"', 'href="' . esc_url( $base . 'styles.css?ver=' . $ver ) . '"', $html );
		$html = str_replace( 'href="icon.svg"', 'href="' . esc_url( $base . 'icon.svg?ver=' . $ver ) . '"', $html );
		// home-screen icons: iPhones need a PNG touch icon (they ignore SVG and draw a plain letter instead)
		$html = str_replace( 'href="apple-touch-icon.png"', 'href="' . esc_url( $base . 'apple-touch-icon.png?ver=' . $ver ) . '"', $html );
		$html = str_replace( 'href="manifest.webmanifest"', 'href="' . esc_url( self::manifest_url() ) . '"', $html );
		$html = str_replace( 'src="app.js"', 'src="' . esc_url( $base . 'app.js?ver=' . $ver ) . '"', $html );
		$boot = '<script>window.NB_BASE=' . wp_json_encode( $base ) . ';window.NB_CONFIG=' . wp_json_encode( $cfg ) . ';</script>' . "\n"
			. '<script src="' . esc_url( $base . 'books.js?ver=' . $ver ) . '"></script>';
		$html = str_replace( '<script src="books.js"></script>', $boot, $html );

		$html = preg_replace( '#<title>(.*?)</title>#', '<title>' . esc_html( self::tab_title() ) . '</title>', $html, 1 );
		$html = str_replace( 'content="NotationBible.Com"', 'content="' . esc_attr( self::tab_title() ) . '"', $html );
		return $html;
	}

	/**
	 * [notation_bible ref="John 3:16" height="80vh"]
	 * Embeds the full reader in an iframe, which keeps the theme's CSS and the reader apart.
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'ref'    => '',
				'height' => '80vh',
			),
			$atts,
			'notation_bible'
		);
		$src = self::page_url();
		if ( '' !== $atts['ref'] ) {
			$src = add_query_arg( 'ref', rawurlencode( $atts['ref'] ), $src );
		}
		$height = preg_match( '/^\d+(\.\d+)?(px|vh|em|rem|%)$/', $atts['height'] ) ? $atts['height'] : '80vh';
		return sprintf(
			'<iframe class="notation-bible-embed" src="%s" title="%s" style="width:100%%;height:%s;border:0;border-radius:12px;display:block" loading="lazy" allow="microphone; clipboard-write"></iframe>',
			esc_url( $src ),
			esc_attr__( 'Notation Bible', 'notation-bible' ),
			esc_attr( $height )
		);
	}
}
