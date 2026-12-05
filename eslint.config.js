// ESLint flat config for the GAME project (src/). The CMS app has its own
// config at cms/eslint.config.js and is deliberately excluded here.
//
// Philosophy: this linter exists to surface *real problems* — dead bindings,
// unreachable code, undefined references, React hook mistakes. It deliberately
// enables NO stylistic rules (quotes, semicolons, indentation, spacing).
// The codebase is ~233 files of pre-existing, internally consistent style;
// a report full of formatting complaints would bury the findings that matter.
//
// Run with:  npm run lint
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

/** Components that pass a `title` prop straight onto their DOM element (a `...rest` spread). */
const TITLE_PASS_THROUGH = ['KitButton', 'CloseX', 'MinimizeButton', 'MaximizeButton'];

/** Files allowed a browser tooltip: `{ file, why }`. */
const NATIVE_TITLE_ALLOWED = [];

export default [
    {
        // Build output, dependencies, the separate CMS app (own config),
        // and archived code that is kept for reference only.
        ignores: [
            'dist/**',
            'dist-perf/**',
            'dist-perf-prof/**',
            'node_modules/**',
            'cms/**',
            'archive/**',
            'src-tauri/**',
            'public/**',
            'scripts/**',
            '.claude/**',
            '_art_leftovers/**',
            'docs/**',
        ],
    },

    // ---- Game source: browser + ES modules + JSX ----
    {
        files: ['**/*.{js,jsx}'],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: 'module',
            globals: {
                ...globals.browser,
                // Injected by Vite's `define` from package.json (CR2-145).
                __APP_VERSION__: 'readonly',
                __BUILD_NAME__: 'readonly',
            },
            parserOptions: {
                ecmaFeatures: { jsx: true },
            },
        },
        plugins: {
            'react-hooks': reactHooks,
        },
        rules: {
            // ESLint's recommended set must be spread *inside* `rules`, not at
            // the top level of the config object. A top-level spread of
            // `js.configs.recommended` puts its rules on a `rules` key that this
            // object's own `rules` key then replaces wholesale — which is what
            // used to happen here, silently leaving ~6 rules on instead of ~40
            // (no-undef among the ones that went missing).
            ...js.configs.recommended.rules,

            // --- Rules that catch real bugs (kept on, at error) ---
            // The recommended set gives us: no-undef, no-unreachable,
            // no-dupe-keys, no-dupe-args, no-const-assign, no-cond-assign,
            // no-fallthrough, no-self-assign, valid-typeof, use-isnan, etc.
            // The overrides below intentionally come after it.

            // Unused variables and imports: the single most useful signal for
            // dead code. Args are only reported after the last used one, and
            // a leading underscore marks a deliberate throwaway.
            'no-unused-vars': ['error', {
                args: 'after-used',
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_',
                caughtErrors: 'none', // `catch (e) {}` with unused e is idiomatic here
                ignoreRestSiblings: true,
            }],

            // React hooks correctness — wrong hook order / conditional hooks are
            // genuine runtime bugs.
            'react-hooks/rules-of-hooks': 'error',
            // Dependency arrays: warn, not error. Some omissions in this codebase
            // are deliberate (run-once effects); worth reading, not worth blocking.
            'react-hooks/exhaustive-deps': 'warn',

            // --- Deliberately OFF, with reasons ---

            // The engine layer logs to console on purpose (there is a logger
            // wrapper, but direct console use is widespread and intentional).
            'no-console': 'off',

            // `debugger` should never ship; keep it as an error.
            'no-debugger': 'error',

            // Empty blocks appear in defensive try/catch throughout; low signal.
            'no-empty': ['error', { allowEmptyCatch: true }],

            // NOTE: no stylistic rules on purpose — see header comment.
        },
    },

    // ---- No browser tooltips in the game's UI (the owner's rule): the game's own
    // tooltip says it (`Tooltip`, or `data-tip` on a plain element), or nothing does.
    // Caught: a `title` attribute on a DOM element, or on a component that passes it straight
    // to one; an SVG `<title>` (browsers show it as a tooltip too: `aria-label` names a
    // picture instead); a `title` set from script.
    {
        files: ['src/ui/**/*.{js,jsx}'],
        ignores: [
            // The allow-list: a file where a browser tooltip cannot be avoided, one line each
            // saying why. Empty: nothing in the game needs one.
            ...NATIVE_TITLE_ALLOWED.map(entry => entry.file),
        ],
        rules: {
            'no-restricted-syntax': ['error',
                {
                    selector: `JSXOpeningElement[name.name=/^([a-z]|${TITLE_PASS_THROUGH.join('$|')}$)/] > JSXAttribute[name.name='title']`,
                    message: 'No browser tooltips: use the game tooltip (`data-tip`, or wrap it in `Tooltip`), or drop it if it only repeats a visible label. Keep `aria-label`.',
                },
                {
                    selector: "JSXOpeningElement[name.name='title']",
                    message: 'An SVG <title> shows as a browser tooltip: name the picture with `aria-label` instead.',
                },
                {
                    selector: "CallExpression[callee.property.name='setAttribute'][arguments.0.value='title']",
                    message: 'No browser tooltips: set `data-tip` instead.',
                },
                {
                    selector: "AssignmentExpression[left.type='MemberExpression'][left.property.name='title']",
                    message: 'No browser tooltips: set `data-tip` instead (or, for a plain object, use another key).',
                },
            ],
        },
    },

    // ---- Tests: vitest globals, plus Node's — tests read fixtures with
    // fs / __dirname / process, which vitest provides at runtime (CR3-025).
    {
        files: ['src/tests/**/*.{js,jsx}'],
        languageOptions: {
            globals: {
                ...globals.browser,
                ...globals.node,
                ...globals.vitest,
            },
        },
    },

    // ---- Node-side scripts, tools, the bench and config files ----
    // ⚠ These are .mjs/.cjs, which the game-source block above (**/*.{js,jsx})
    // does not match — so until now they were linted with NO rules at all.
    {
        files: [
            'tools/**/*.mjs',
            'bench/**/*.{js,mjs}',
            'scripts/**/*.{js,mjs,cjs}',
            '*.config.js',
            '*.config.mjs',
        ],
        languageOptions: {
            globals: { ...globals.node },
        },
        rules: {
            ...js.configs.recommended.rules,
            'no-unused-vars': ['error', {
                args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_',
                caughtErrors: 'none', ignoreRestSiblings: true,
            }],
        },
    },
];
