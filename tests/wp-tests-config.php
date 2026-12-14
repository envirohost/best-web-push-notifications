<?php
/**
 * WordPress test suite configuration, driven by environment variables.
 *
 * @package BWPN
 */

$bwpn_env = static function ( $name, $fallback ) {
	$value = getenv( $name );
	return false === $value ? $fallback : $value;
};

define( 'ABSPATH', rtrim( $bwpn_env( 'WP_CORE_DIR', '/tmp/wordpress' ), '/' ) . '/' );
define( 'DB_NAME', $bwpn_env( 'WP_TESTS_DB_NAME', 'wordpress_test' ) );
define( 'DB_USER', $bwpn_env( 'WP_TESTS_DB_USER', 'root' ) );
define( 'DB_PASSWORD', $bwpn_env( 'WP_TESTS_DB_PASSWORD', '' ) );
define( 'DB_HOST', $bwpn_env( 'WP_TESTS_DB_HOST', 'localhost' ) );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
define( 'WP_TESTS_DOMAIN', 'example.org' );
define( 'WP_TESTS_EMAIL', 'admin@example.org' );
define( 'WP_TESTS_TITLE', 'Test Blog' );
define( 'WP_PHP_BINARY', 'php' );
define( 'WPLANG', '' );
define( 'WP_DEBUG', true );

$table_prefix = 'wptests_'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
