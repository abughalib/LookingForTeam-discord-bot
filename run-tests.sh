#!/bin/bash
set -euo pipefail

# Test Runner Script for LookingForTeam Discord Bot Database Tests
echo "Setting up test environment for LookingForTeam Discord Bot"
echo "=================================================="

if [ ! -f "package.json" ]; then
    echo "Error: Please run this script from the project root directory"
    exit 1
fi

if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm ci --legacy-peer-deps
fi

cleanup() {
    if [ -f "test.db" ] || [ -f "test.db-journal" ]; then
        echo "Cleaning up test database..."
        rm -f test.db test.db-journal
    fi
    if [ -f "performance_test.db" ]; then
        echo "Cleaning up performance test database..."
        rm -f performance_test.db
    fi
}
trap cleanup EXIT

echo "Generating Prisma client..."
npx prisma generate

export NODE_ENV=test
export DATABASE_URL="file:./test.db"

echo "Pushing Prisma schema to test database..."
npx prisma db push --skip-generate

echo "Running tests..."
echo "=================================================="

case "${1:-all}" in
    "unit")
        echo "Running unit tests only..."
        npm run test:unit
        ;;
    "integration")
        echo "Running integration tests only..."
        npm run test:integration
        ;;
    "performance")
        echo "Running performance tests..."
        npx jest --testPathPatterns=performance
        ;;
    "coverage")
        echo "Running tests with coverage..."
        npm run test:coverage
        ;;
    "all"|*)
        echo "Running all tests..."
        npm test
        ;;
esac

echo "=================================================="
echo "Test run completed!"
