-include .env
export

# setup for docker-compose-ci build directory
# delete "build" directory to update docker-compose-ci

ifeq (,$(wildcard ./build/))
    $(shell git submodule update --init --remote)
endif

EXTENSION=PageForms

# docker images
MW_VERSION?=1.43
PHP_VERSION?=8.3
DB_TYPE?=mysql
DB_IMAGE?="mariadb:11"

# extensions
SMW_VERSION?=7.1.0
DT_VERSION?=gesinn-it-pub/mediawiki-extensions-DisplayTitle@5.0.1
AL_VERSION?=0.7

# composer
# Enables "composer update" inside of extension
COMPOSER_EXT?=true

# nodejs
# Enables node.js related tests and "npm install"
NODE_JS?=true

# coverage: PCOV is several times faster than Xdebug (line coverage only)
COVERAGE_DRIVER?=pcov

# check for build dir and git submodule init if it does not exist
include build/Makefile

.PHONY: composer-phan
composer-phan: .init
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phan $(COMPOSER_PARAMS)"
endif

.PHONY: composer-phpcs
composer-phpcs: .init
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phpcs $(COMPOSER_PARAMS)"
endif

.PHONY: npm-eslint
npm-eslint: .init
ifdef NODE_JS
	$(show-current-target)
ifdef ESLINT_PARAMS
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npx eslint $(ESLINT_PARAMS)"
else
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npm run eslint"
endif
endif

.PHONY: npm-qunit
npm-qunit: .init
ifdef NODE_JS
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npx qunit --require ./tests/node-qunit/setup.js $(QUNIT_PARAMS)"
endif

# Suppress git "dubious ownership" warning for the volume-mounted extension folder.
# Required after every fresh container start (make install wipes git's global config).
.PHONY: .git-safe-dir
.git-safe-dir: .init
	$(compose-exec-wiki) bash -c "git config --global --add safe.directory $(EXTENSION_FOLDER) 2>/dev/null || true"

# CI coverage run split in two jobs: the JSONScript suite is half of the PHP test time,
# so it runs in a job of its own and the other suites, PHP analysis and JS coverage in another.
# Codecov merges the two uploads of the commit.
# Same shell tail as composer-test-coverage of docker-compose-ci, so the failure handling stays the same.
.PHONY: ci-coverage-quick
ci-coverage-quick: install composer-test-coverage-quick npm-test-coverage

.PHONY: ci-coverage-jsonscript
ci-coverage-jsonscript: install composer-test-coverage-jsonscript

.PHONY: composer-test-coverage-quick
composer-test-coverage-quick: .init .coverage-driver
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki-coverage) bash -c "cd $(EXTENSION_FOLDER) && composer analyze && PF_COVERAGE_SUITES='unit integration-quick' composer phpunit-coverage $(COMPOSER_PARAMS) && composer post-test-coverage > /dev/null 2>&1 || true"
endif

.PHONY: composer-test-coverage-jsonscript
composer-test-coverage-jsonscript: .init .coverage-driver
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki-coverage) bash -c "cd $(EXTENSION_FOLDER) && PF_COVERAGE_SUITES=jsonscript composer phpunit-coverage $(COMPOSER_PARAMS) && composer post-test-coverage > /dev/null 2>&1 || true"
endif

# PHP development cycle: lint (full) + phpunit
# Optional:
#   FILTER=PFFormCacheTest   restricts phpunit via --filter
.PHONY: php-test
php-test: .git-safe-dir
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer lint"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && $(if $(FILTER),PF_FILTER='$(FILTER)' ,)composer phpunit"
endif

# Fast PHP development cycle: like php-test, but without the JSONScript suite
# (the slowest part, about half of the PHPUnit run time). Use it while working on code
# that does not change what a form, parser function or API call outputs as a whole.
# Optional:
#   FILTER=PFFormCacheTest   restricts phpunit via --filter
.PHONY: php-test-quick
php-test-quick: .git-safe-dir
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer lint"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && $(if $(FILTER),PF_FILTER='$(FILTER)' ,)composer phpunit-quick"
endif

# Only the JSONScript suite (end-to-end tests through special pages, parser functions and APIs)
# Optional:
#   FILTER=forminput-year   restricts phpunit via --filter
.PHONY: php-test-jsonscript
php-test-jsonscript: .git-safe-dir
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && $(if $(FILTER),PF_FILTER='$(FILTER)' ,)composer phpunit-jsonscript"
endif

# JS development cycle: eslint + banana-checker + qunit
# Optional:
#   FILE=libs/PF_formInput.js   restricts eslint to one file;
#                               also derives the matching qunit test file
#                               (libs/PF_foo.js → tests/node-qunit/PF_foo.test.js)
.PHONY: js-test
js-test: .git-safe-dir
ifdef NODE_JS
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && $(if $(FILE),npx eslint $(FILE),npm run eslint) && npm run banana-checker"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npx qunit --require ./tests/node-qunit/setup.js $(if $(FILE),$(patsubst libs/%.js,tests/node-qunit/%.test.js,$(FILE)),'tests/node-qunit/**/*.test.js')"
endif

# Full development cycle without reinstalling: lint + phpcs + phpunit + eslint + qunit
# Equivalent to 'make ci' but skips 'make install'. Run before committing.
.PHONY: dev-test
dev-test: .git-safe-dir
ifdef COMPOSER_EXT
	$(show-current-target)
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer lint"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phpcs"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phan"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phpunit"
endif
ifdef NODE_JS
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npm run analyze"
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && npx qunit --require ./tests/node-qunit/setup.js 'tests/node-qunit/**/*.test.js'"
endif

.PHONY: composer-phan-update-baseline
composer-phan-update-baseline: .init ## Re-generate baseline and fix indentation for PHPCS
	$(compose-exec-wiki) bash -c "cd $(EXTENSION_FOLDER) && composer phan -- --save-baseline=.phan/baseline.php"
	unexpand --first-only -t 4 .phan/baseline.php > /tmp/baseline.php && mv /tmp/baseline.php .phan/baseline.php
