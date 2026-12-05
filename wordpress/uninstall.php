<?php
// Removes Notation Bible's settings when the plugin is deleted. Readers' notes live in their own browsers and are not touched.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}
$nb_settings = get_option( 'nb_settings', array() );
if ( is_array( $nb_settings ) && ! empty( $nb_settings['delete_data'] ) ) {
	global $wpdb;
	foreach ( array( 'readers', 'sessions', 'reader_data', 'groups', 'group_members' ) as $nb_t ) {
		$wpdb->query( 'DROP TABLE IF EXISTS ' . $wpdb->prefix . 'nb_' . $nb_t ); // phpcs:ignore WordPress.DB
	}
	delete_option( 'nb_db_version' );
	delete_option( 'nb_groups_db' );
	// readers' book copies go with their accounts
	$nb_up   = wp_upload_dir( null, false );
	$nb_root = trailingslashit( $nb_up['basedir'] ) . 'notation-bible/reader-books';
	if ( is_dir( $nb_root ) ) {
		$nb_it = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $nb_root, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST );
		foreach ( $nb_it as $nb_f ) {
			$nb_f->isDir() ? @rmdir( $nb_f->getPathname() ) : @unlink( $nb_f->getPathname() ); // phpcs:ignore
		}
		@rmdir( $nb_root ); // phpcs:ignore
	}
}
wp_clear_scheduled_hook( 'nb_cleanup_sessions' );
delete_option( 'nb_settings' );
delete_option( 'nb_last_check' );
delete_option( 'nb_flush_rewrite' );
delete_option( 'nb_auto_update_set' );
delete_site_transient( 'nb_latest_release' );
// Commentary packs are plugin files kept in uploads: they go with the plugin.
require_once __DIR__ . '/includes/class-nb-packs.php';
NB_Packs::remove_all();
