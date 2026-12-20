/**
 * ~300+ developer terms that are NOT typos even though they are not common English.
 * Used by own-vocabulary near-miss typo detection (claude-spec §2 detector 6b).
 * Lowercase, letters only. One whitespace-separated string, split at load.
 */
export const DEV_WORDS_RAW = `
api apis async await auth authn authz backend backends bash bool boolean booleans
branch branches bugfix bugfixes builtin builtins bundler bundle bundles cache cached caching
callback callbacks changelog checkout chmod chown cicd classname cli clis clojure cmake
codebase codebases codegen commit commits committed config configs configure configured
cron crontab css csv daemon daemons dataclass dataframe dataset datasets datetime dbs debug
debugger debugging decrement dedupe deduped dedup deps deploy deployed deploys deployment
deployments deprecate deprecated deserialize devops diff diffs dir dirs dist django docker
dockerfile dockerized docs dotfile dotfiles enum enums env envs eslint esm endpoint endpoints
fastapi favicon fetch fetched fetches filename filenames filepath filesystem fixme fixture fixtures
flaky flex formatter frontend frontends func funcs gcloud gemfile getter getters git github
gitignore gitlab golang gradle graphql grep gzip hardcode hardcoded hashmap hostname hotfix
hotfixes html http https hydrate hydration idempotent impl impls init initialize initialized inline
inlined int ints iterable iterator iterators javascript jenkins jest jira json jsonl jsx kafka
keybinding keybindings kotlin kubectl kubernetes lambda lambdas linter linters linting lint
localhost lockfile lockfiles logger loggers lookup lookups macos makefile malloc markdown memoize
memoized metadata middleware middlewares minify minified mixin mixins mkdir mocha mock mocked mocks
monorepo monorepos multiline mutex mutexes mysql namespace namespaces navbar nginx nodejs noop npm
npx nullable num nums oauth onboarding param params parse parsed parser parsers parsing
pnpm podman postgres postgresql precommit prefetch preload preprocessor prettier proxied proxies
pubsub pytest python quickstart readme readonly realtime rebase rebased rebasing recurse recursion
redis redux refactor refactored refactoring refactors regex regexes regexp renderer repo repos
repl resize resized rerender rerun reruns resolver resolvers rollback rollout rspec runtime runtimes
rustc rustup scaffold scaffolding schema schemas scss sdk sdks serializer serialize serialized
setter setters sidebar sidecar signup sql sqlite ssh stacktrace stderr stdin stdout struct structs
subcommand subcommands subdir subdirectory subfolder submodule submodules subprocess subtree
sudo svelte svg symlink symlinks syscall tailwind tarball terraform testcase testcases timestamp
timestamps timeout timeouts tmux todo todos toml tooltip tooltips truthy falsy tsconfig tuple
tuples typecheck typedef typescript ubuntu uncomment unicode unittest unmount unset untracked
upsert uptime url urls usb utf util utils uuid validator validators vercel vim vite vitest vscode
webhook webhooks webpack websocket websockets whitespace wiki workflow workflows workspace
workspaces wrapper wrappers xcode yaml yarn zod zsh
args argv kwargs stdlib lodash axios nextjs nuxt vue react reactjs angular
tsx mjs cjs dotenv postcss rollup esbuild turbo turborepo nodemon
openai anthropic claude gpt llm llms prompt prompts tokenizer embeddings
ec aws gcp azure lambda dynamo dynamodb cloudflare heroku netlify supabase firebase prisma
drizzle sequelize mongoose mongodb elasticsearch grafana prometheus kibana datadog sentry
ansible helm istio kustomize argocd jupyter notebook numpy pandas scipy matplotlib pytorch
tensorflow sklearn conda venv virtualenv pipenv poetry pyproject setuptools cargo crate crates
rustfmt clippy gofmt golangci homebrew brew apt yum pacman dnf systemd systemctl journalctl
ssl tls cert certs jwt jwts csrf cors xss sanitize sanitized sanitizer cookie cookies
frontmatter codemod codemods lerna nx changeset changesets semver prerelease
autocomplete autoformat autosave backfill backport backports bikeshed bootstrap bootstrapped
breakpoint breakpoints bytecode cacheable chatbot checkbox checkboxes cleanup codeowners
config dataloader dedicated dropdown dropdowns eslintrc finetune frontmatter
geolocation hashing hotkey hotkeys iframe iframes inode keypress keystroke linux
lifecycle loopback mainnet microservice microservices misconfigured multithreaded
nullish offline onclick onchange overengineered paginate paginated pagination passwordless
permalink pipeline pipelines plaintext playwright plugin plugins polyfill polyfills
postinstall prepend prepended programmatically queryable ratelimit reindex relogin
repro repros roadmap scrollbar serverless shebang singleton slugify spinner
stateful stateless subclass subclasses substring subtask subtasks sync syncing tabbed
templating testnet throttle throttled toolchain toolbar typeahead unarchive uncaught
unhandled unmarshal unregister unstaged untyped upgrader userland username usernames
viewport walkthrough wireframe wireframes
`;

export const DEV_WORDS: Set<string> = new Set(DEV_WORDS_RAW.split(/\s+/).filter(Boolean));
