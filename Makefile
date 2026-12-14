DEPLOY_HOST := world4you
DEPLOY_DIR  := web/basix/

css:
	npx sass css/style.scss css/style.css --source-map
	npx sass css/style.scss css/style.min.css --style=compressed --source-map

lint:
	npx eslint src/
	npx prettier --check src/

typecheck:
	npx tsc --noEmit

test: build
	@for tz in UTC Europe/Vienna America/New_York; do \
		echo "== TZ=$$tz"; \
		TZ=$$tz node --test --test-force-exit test/*.test.mjs || exit 1; \
		done

e2e: build
	npx playwright test
	node e2e/summarize.mjs

# Accept the current findings as the new baseline (after fixing issues, to lock in the improvement).
e2e-baseline: build
	rm -rf e2e/.results
	UPDATE_BASELINE=1 npx playwright test pages.spec.mjs
	node e2e/summarize.mjs --update-baseline

# Safari's engine (needs `npx playwright install webkit` once).
e2e-webkit: build
	E2E_WEBKIT=1 npx playwright test --project=webkit --project=mobile-safari

# Everything that must pass before a release.
check: lint typecheck test e2e

build: css
	npx tsc

up:
	docker compose up -d

down:
	docker compose down

deploy: ## rsync the whole repo (minus node_modules/.git) to world4you:web/basix/
	rsync -avz --delete \
		--exclude='/.git/' \
		--exclude='/node_modules/' \
		--exclude='/.env' \
		--exclude='/.claude/' \
		$(CURDIR)/ $(DEPLOY_HOST):$(DEPLOY_DIR)

.PHONY: css lint typecheck test e2e e2e-baseline e2e-webkit check build up down deploy
