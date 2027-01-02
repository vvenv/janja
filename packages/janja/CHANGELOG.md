# Changelog

## [4.16.0](https://github.com/vvenv/janja/compare/janja-v4.15.0...janja-v4.16.0) (2027-01-02)


### Features

* break conditional attribute blocks by directive nesting ([f8207a8](https://github.com/vvenv/janja/commit/f8207a8df1382ddafedbddba8488cb956b8f1632))

## [4.15.0](https://github.com/vvenv/janja/compare/janja-v4.14.0...janja-v4.15.0) (2027-01-01)


### Features

* wrap long opening-tag attributes at printWidth ([d0456cd](https://github.com/vvenv/janja/commit/d0456cd0128c0d46bd7398bd4910ac5fa69277a8))

## [4.14.0](https://github.com/vvenv/janja/compare/janja-v4.13.0...janja-v4.14.0) (2026-12-23)


### Features

* integrate janja-language-server into CLI and server for type checking, hover, and completions ([0e18240](https://github.com/vvenv/janja/commit/0e182401f00a53c9388e92e4614e39373e85c178))

## [4.13.0](https://github.com/vvenv/janja/compare/janja-v4.12.0...janja-v4.13.0) (2026-12-11)


### Features

* **format:** enhance JS indentation logic and add tests for multiline arguments ([389b6f5](https://github.com/vvenv/janja/commit/389b6f5e1a5b7e585ae98badc21981896146182c))

## [4.12.0](https://github.com/vvenv/janja/compare/janja-v4.11.0...janja-v4.12.0) (2026-12-06)


### Features

* **filter-docs:** implement project filter documentation and enhance hover support ([4c43132](https://github.com/vvenv/janja/commit/4c431329a47461ce5427c0cde4d7bda7d24e566c))

## [4.11.0](https://github.com/vvenv/janja/compare/janja-v4.10.0...janja-v4.11.0) (2026-12-06)


### Features

* **project-config:** add project filter support and enhance diagnostics ([7c69bc1](https://github.com/vvenv/janja/commit/7c69bc1bcb9f95dfbd02a04bdb14e270cd9a2e97))

## [4.10.0](https://github.com/vvenv/janja/compare/janja-v4.9.0...janja-v4.10.0) (2026-12-04)


### Features

* **format:** improve JS indentation by counting leading closing braces ([2d925ba](https://github.com/vvenv/janja/commit/2d925ba9679438f392c6147dca27d93304d6ede1))

## [4.9.0](https://github.com/vvenv/janja/compare/janja-v4.8.0...janja-v4.9.0) (2026-12-03)


### Features

* **format:** add utility function for finding HTML tag ends ([baa7ceb](https://github.com/vvenv/janja/commit/baa7cebd81e88195c52ef91182c82feb28e64daa))

## [4.8.0](https://github.com/vvenv/janja/compare/janja-v4.7.0...janja-v4.8.0) (2026-12-03)


### Features

* **format:** enhance Janja tag normalization and HTML indentation ([4828aba](https://github.com/vvenv/janja/commit/4828abaa10e8749bff217700a56f89bd889166b9))

## [4.7.0](https://github.com/vvenv/janja/compare/janja-v4.6.0...janja-v4.7.0) (2026-12-03)


### Features

* **include:** enhance `last` modifier functionality for includes ([ced458b](https://github.com/vvenv/janja/commit/ced458b4ba30b7e9c7aa75ae7ff53d2a2de87631))

## [4.6.0](https://github.com/vvenv/janja/compare/janja-v4.5.0...janja-v4.6.0) (2026-12-03)


### Features

* **format:** introduce HTML scanning functionality for indentation ([7e233d9](https://github.com/vvenv/janja/commit/7e233d9387ec98bcb1df72ae572ab6b390953a50))

## [4.5.0](https://github.com/vvenv/janja/compare/janja-v4.4.0...janja-v4.5.0) (2026-12-03)


### Features

* **include:** add support for `once` and `last` modifiers in include directive ([7fad178](https://github.com/vvenv/janja/commit/7fad178773f4df5aba8d7f8ee03e810653e156e3))


### Bug Fixes

* **format:** never scan tags inside multi-line comments ([dd669d8](https://github.com/vvenv/janja/commit/dd669d81ae870451ac7309ed8a5899d67116677b))

## [4.4.0](https://github.com/vvenv/janja/compare/janja-v4.3.0...janja-v4.4.0) (2026-12-01)


### Features

* **format:** add JS reindentation for script elements ([3f928aa](https://github.com/vvenv/janja/commit/3f928aa4332eb7cc65e168084037145d4e618c60))
* **format:** enhance CSS reindentation within stylesheet blocks ([1bd1c63](https://github.com/vvenv/janja/commit/1bd1c6382915cd01500f4916572ac5f9e76a702d))
* **include:** enhance dynamic path handling in `include` directive ([a8f6803](https://github.com/vvenv/janja/commit/a8f6803bef0690eab69add32890f0896b2aabbdc))
* **stylesheet:** enhance stylesheet handling and reindentation ([17a0c4e](https://github.com/vvenv/janja/commit/17a0c4e5e3a0b68767cf3f96489796615ed8f1d9))

## [4.3.0](https://github.com/vvenv/janja/compare/janja-v4.2.0...janja-v4.3.0) (2026-12-01)


### Features

* **include:** introduce `include ... with` syntax for scoped context ([2bbcdb7](https://github.com/vvenv/janja/commit/2bbcdb7067b2ab766b44896c6769449a17e9606a))

## [4.2.0](https://github.com/vvenv/janja/compare/janja-v4.1.0...janja-v4.2.0) (2026-12-01)


### Features

* add stylesheet/stylesheets for co-located CSS ([bd58193](https://github.com/vvenv/janja/commit/bd581939050e7148a9b7caa40bf3739979f9972d))
* **format:** reindent HTML and block directives when formatting ([b8418eb](https://github.com/vvenv/janja/commit/b8418eb4300d23a23e815ddf7541c76e16cfb6c7))

## [4.1.0](https://github.com/vvenv/janja/compare/janja-v4.0.0...janja-v4.1.0) (2026-11-04)


### Features

* **security:** add optional render resource limits ([0c99b65](https://github.com/vvenv/janja/commit/0c99b650cc53cd69bd5fc199837cee78ff938e30))

## [4.0.0](https://github.com/vvenv/janja/compare/janja-v3.0.0...janja-v4.0.0) (2026-10-13)


### ⚠ BREAKING CHANGES

* **janja:** a named argument is no longer passed positionally. `x | split(sep=",")` now calls the filter with `{ sep: "," }`; write `x | split(",")` for filters that take positional arguments.

### Bug Fixes

* **janja:** let templates include themselves ([4598c2b](https://github.com/vvenv/janja/commit/4598c2b7e7d258ca8fdf603e9d47ae7c932671e7))
* **janja:** pass named arguments as an object and hide inherited names ([3092f31](https://github.com/vvenv/janja/commit/3092f31c384d8bb7941a6ed25fbb9fe435343ff0))
* **janja:** write macro output where the macro is called ([b8841fc](https://github.com/vvenv/janja/commit/b8841fc98dc4e2e1c7d2d10cfb9e1a1a561bdd92))


### Performance Improvements

* **janja:** escape with a pre-check and a single replace ([06ec03d](https://github.com/vvenv/janja/commit/06ec03d81971816dda46d375db6113a947c867af))
* **janja:** share one compilation between concurrent renders ([7bf61b3](https://github.com/vvenv/janja/commit/7bf61b31ef47eba23f7164c2f66c349e571a71ad))

## [3.0.0](https://github.com/vvenv/janja/compare/janja-v2.9.0...janja-v3.0.0) (2026-10-13)


### ⚠ BREAKING CHANGES

* **janja:** errors throw unless a `debug` handler is passed; `null` and `undefined` output nothing; several expressions that silently evaluated wrongly now evaluate correctly or are rejected; `deepEscape` escapes; `with` no longer exposes outer names' mutations to the value; precompiled output is an ES module with a different shape; the CommonJS file is `dist/index.cjs`; `validateTemplate()` reports parser errors.

### Features

* **janja:** harden the engine, define the language, add streaming and tooling APIs ([5785aa7](https://github.com/vvenv/janja/commit/5785aa775045217a1e4f7be1d8c82a098516e7a9))

## [2.9.0](https://github.com/vvenv/janja/compare/janja-v2.8.0...janja-v2.9.0) (2026-05-13)


### Features

* add CLI, integration examples, and new core features ([4a8420a](https://github.com/vvenv/janja/commit/4a8420a3aed8047decef838ca78dd96575d6318f))
* add error recovery, validation, and benchmarking infrastructure ([32006ba](https://github.com/vvenv/janja/commit/32006bad24fd79590d040db7ea3f15c95da2d138))

## [2.8.0](https://github.com/vvenv/janja/compare/janja-v2.7.0...janja-v2.8.0) (2026-05-11)


### Features

* add node fomatter ([1349a50](https://github.com/vvenv/janja/commit/1349a50a5b5862c96b4cd022af8f991788d453cd))

## [2.7.0](https://github.com/vvenv/janja/compare/janja-v2.6.0...janja-v2.7.0) (2025-12-17)


### Features

* add space-between rule ([5075719](https://github.com/vvenv/janja/commit/5075719ff9f5bb68786deaa53867700f07f66a1d))

## [2.6.0](https://github.com/vvenv/janja/compare/janja-v2.5.1...janja-v2.6.0) (2025-12-13)


### Features

* add eslint plugin ([bbd5c48](https://github.com/vvenv/janja/commit/bbd5c48d4d609d0a4887ca534065b9f8030e6705))

## [2.5.1](https://github.com/vvenv/janja/compare/janja-v2.5.0...janja-v2.5.1) (2025-12-12)


### Bug Fixes

* publish ([534f85a](https://github.com/vvenv/janja/commit/534f85a83954342a2a5c6ee0bb5e128614053bf9))

## [2.5.0](https://github.com/vvenv/janja/compare/janja-v2.4.3...janja-v2.5.0) (2025-12-12)


### Features

* bump ([271a430](https://github.com/vvenv/janja/commit/271a43074a61a25200912b95157b01e254d3e17c))

## [2.4.3](https://github.com/vvenv/janja/compare/janja-v2.4.2...janja-v2.4.3) (2025-12-06)


### Bug Fixes

* macro style ([36c877e](https://github.com/vvenv/janja/commit/36c877e2bc8bcdf6ad4671004a01877ac4461992))

## [2.4.2](https://github.com/vvenv/janja/compare/janja-v2.4.1...janja-v2.4.2) (2025-12-06)


### Bug Fixes

* macro support ([9f0b04c](https://github.com/vvenv/janja/commit/9f0b04c2bceab61bf7fc0072bc5c2438d9240543))

## [2.4.1](https://github.com/vvenv/janja/compare/janja-v2.4.0...janja-v2.4.1) (2025-12-06)


### Bug Fixes

* number token ([c18536b](https://github.com/vvenv/janja/commit/c18536bf6be26ae66ea7ea2bbe00998eb1d06e15))

## [2.4.0](https://github.com/vvenv/janja/compare/janja-v2.3.0...janja-v2.4.0) (2025-11-30)


### Features

* update comment syntax to support directives inside ([619b0f4](https://github.com/vvenv/janja/commit/619b0f4ce3e3131a9212bd2143ceeab8fd688d96))


### Bug Fixes

* compiler for unknown node ([d68a678](https://github.com/vvenv/janja/commit/d68a678a6c2d474e30d29f47d4de19d0719fde5b))

## [2.3.0](https://github.com/vvenv/janja/compare/janja-v2.2.0...janja-v2.3.0) (2025-11-30)


### Features

* add loop object to for loop ([babec25](https://github.com/vvenv/janja/commit/babec255baf5b78833fded71407db952fcc625ca))
* support default value in for loop ([3a0bc17](https://github.com/vvenv/janja/commit/3a0bc17e80cf51a9cdf7749f2bbb5a052e727396))


### Bug Fixes

* enforce consistent type imports across the codebase ([d552207](https://github.com/vvenv/janja/commit/d5522070d1af8de2c1e0309e5c165df412a5f547))

## [2.2.0](https://github.com/vvenv/janja/compare/janja-v2.1.3...janja-v2.2.0) (2025-11-29)


### Features

* support parser and compiler alias ([9d5e08b](https://github.com/vvenv/janja/commit/9d5e08b9bd7da63a4201edb5212e9a3723f7dd63))

## [2.1.3](https://github.com/vvenv/janja/compare/janja-v2.1.2...janja-v2.1.3) (2025-11-29)


### Bug Fixes

* types ([c00049c](https://github.com/vvenv/janja/commit/c00049cc36427fc0999503903e0e9776c8f3b4dd))
* unknown node ([2c875a9](https://github.com/vvenv/janja/commit/2c875a9c143e97a8477462c707278fe96dc54e91))

## [2.1.2](https://github.com/vvenv/janja/compare/janja-v2.1.1...janja-v2.1.2) (2025-11-29)


### Bug Fixes

* lint ([1dd24fd](https://github.com/vvenv/janja/commit/1dd24fd422ba25f2711eafa5cf760b83c461e005))
* unexpected node ([e4db426](https://github.com/vvenv/janja/commit/e4db426bac0a51f353cd6d7d451b6fab01d07cde))

## [2.1.1](https://github.com/vvenv/janja/compare/janja-v2.1.0...janja-v2.1.1) (2025-11-26)


### Bug Fixes

* rollup config ([7903e62](https://github.com/vvenv/janja/commit/7903e6208760b9c84fd1c06c73a43791ef802ac0))

## [2.1.0](https://github.com/vvenv/janja/compare/janja-v2.0.1...janja-v2.1.0) (2025-11-22)


### Features

* add plugins option to renderer ([9d1bc97](https://github.com/vvenv/janja/commit/9d1bc97d8eeaa7e769794ed2764c398c16059db5))

## [2.0.1](https://github.com/vvenv/janja/compare/janja-v2.0.0...janja-v2.0.1) (2025-11-18)


### Bug Fixes

* include directive ([a6ae0e7](https://github.com/vvenv/janja/commit/a6ae0e74b24973c7b672396f91ee0516092876c2))

## [2.0.0](https://github.com/vvenv/janja/compare/janja-v1.1.0...janja-v2.0.0) (2025-11-16)


### ⚠ BREAKING CHANGES

* rewrite

### Code Refactoring

* rewrite ([73fc01e](https://github.com/vvenv/janja/commit/73fc01e44f769c83d3c8341f373343e7151d88da))

## [1.1.0](https://github.com/vvenv/janja/compare/janja-v1.0.0...janja-v1.1.0) (2025-10-28)


### Features

* support is expression ([6e373a9](https://github.com/vvenv/janja/commit/6e373a9ed6ec536fd71da618c3dcfcc08a5408e0))
* support null and undefined token ([f18d2fc](https://github.com/vvenv/janja/commit/f18d2fc1c7a57b69811c920f5464706f56788039))

## 1.0.0 (2025-10-26)


### Features

* add div and mul filter ([66ddcea](https://github.com/vvenv/janja/commit/66ddcea5aa64e8ab2880915558f714ee674c749a))
* rewrite to support layout and include well ([49482ae](https://github.com/vvenv/janja/commit/49482ae8940e1e660e0af0bc9435cdbf14f83f2a))


### Bug Fixes

* macro and call ([3d15772](https://github.com/vvenv/janja/commit/3d15772adfd752f438eda5ab482c4452ac484cfc))
* rename minus filter to sub ([53b8885](https://github.com/vvenv/janja/commit/53b8885914a517ecfb84f7d0b908c8037b90c09e))
* support dot symbol ([92758a8](https://github.com/vvenv/janja/commit/92758a894834322784d345525ce82c6d63ecada1))
* **template:** unify error message casing to lowercase 'unexpected' ([ff1a047](https://github.com/vvenv/janja/commit/ff1a04767f64dc0e190902570d35e552c3cdbfc1))
