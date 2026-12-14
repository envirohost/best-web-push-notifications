<?php
/**
 * PHPUnit bootstrap: WordPress test suite from wp-phpunit/wp-phpunit.
 *
 * Environment variables (defaults in brackets):
 * WP_CORE_DIR [/tmp/wordpress], WP_TESTS_DB_NAME [wordpress_test],
 * WP_TESTS_DB_USER [root], WP_TESTS_DB_PASSWORD [''], WP_TESTS_DB_HOST [localhost].
 *
 * @package BWPN
 */

$bwpn_root = dirname( __DIR__ );
require_once $bwpn_root . '/vendor/yoast/phpunit-polyfills/phpunitpolyfills-autoload.php';

putenv( 'WP_PHPUNIT__TESTS_CONFIG=' . __DIR__ . '/wp-tests-config.php' );
$bwpn_tests_dir = getenv( 'WP_TESTS_DIR' ) ? getenv( 'WP_TESTS_DIR' ) : $bwpn_root . '/vendor/wp-phpunit/wp-phpunit';

require_once $bwpn_tests_dir . '/includes/functions.php';

tests_add_filter(
	'muplugins_loaded',
	static function () use ( $bwpn_root ) {
		require $bwpn_root . '/best-web-push-notifications.php';
	}
);

tests_add_filter(
	'setup_theme',
	static function () {
		BWPN_Activator::activate();
	}
);

require $bwpn_tests_dir . '/includes/bootstrap.php';
require_once __DIR__ . '/class-bwpn-test-case.php';
