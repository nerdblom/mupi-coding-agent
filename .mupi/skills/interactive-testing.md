---
name: interactive-testing
description: Test and debug mupi's interactive mode in a controlled tmux terminal. Use for TUI behavior checks and interactive release smoke tests.
---

# Testing mupi Interactive Mode with tmux

Run the TUI in a controlled terminal (from the repo root, two directories above this skill):

```bash
tmux new-session -d -s mupi-test -x 80 -y 24
tmux send-keys -t mupi-test "./mupi-test.sh" Enter
sleep 3 && tmux capture-pane -t mupi-test -p     # capture after startup
tmux send-keys -t mupi-test "your prompt here" Enter
tmux send-keys -t mupi-test Escape               # special keys (also C-o for ctrl+o, etc.)
tmux kill-session -t mupi-test
```

For release smoke tests, start the tmux session with `-c /tmp` and replace `./mupi-test.sh` with the absolute path to the release binary. Test the Node build (`node packages/coding-agent/dist/bundle/cli.js`, or `mupi` after `npm link`) and the standalone Bun binary separately, submit a prompt, and wait for the model reply; startup alone is not a passing smoke test.
