# List available recipes
default:
    @just --list

# Build all packages
build:
    npm run build

# Run all non-e2e tests (needs a build first)
test:
    ./test.sh

# Install dependencies, build, and link the `mupi` command to this checkout
install:
    npm install --ignore-scripts
    npm run build
    cd packages/coding-agent && npm link --ignore-scripts
