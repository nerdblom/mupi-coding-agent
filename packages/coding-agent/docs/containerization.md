# Run mupi in an isolated environment

Use an isolated environment to limit the files, credentials, processes, and network services that generated commands can access or affect.

You can isolate the complete mupi process or keep mupi on the host and route selected tools into an isolated environment.

## Choose an isolation method

| Method | Where mupi runs | What is isolated | Credential handling | Best for |
|---|---|---|---|---|
| Plain Docker | Container | mupi, built-in tools, `!` commands, and extensions | Credentials passed into the container | A straightforward local container boundary |
| Gondolin extension | Host | Built-in tools and `!` commands | Stored mupi credentials remain on the host, but commands inherit host environment variables | A local micro-VM for tool execution while retaining the host interface |

The method changes where extensions run. When the complete mupi process runs inside an isolated environment, its extensions run there too. When host mupi delegates built-in tools through Gondolin, other extension tools still run on the host unless they also delegate their work.

## Decide what mupi can access

An isolated process can still affect resources you expose to it:

- A read-write host mount lets mupi modify those host files.
- Mounting `~/.mupi/agent` exposes your mupi credentials, settings, extensions, and sessions.
- Environment variables passed into a container are available to processes inside it.
- Network access may allow code or tool output to leave the environment.
- Tool-only isolation does not constrain the host mupi process or extension tools that do not use the isolated backend.

Expose only the working folder, credentials, and network destinations needed for the task. Use read-only mounts or copy files into and out of the environment when you do not want writes to affect the host.

## Run mupi in plain Docker

Plain Docker provides the simplest whole-process container boundary.

### Build the image

This image builds mupi from a checkout of the repository (alternatively, `npm install -g --ignore-scripts @nerdblom/mupi-coding-agent` in the image). From the checkout root, create `Dockerfile.mupi`:

```dockerfile
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates git fd-find ripgrep \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/mupi
COPY . .
RUN npm install --ignore-scripts && npm run build

WORKDIR /workspace
ENTRYPOINT ["node", "/opt/mupi/packages/coding-agent/dist/cli.js"]
```

Add a `.dockerignore` that excludes `node_modules` and the `dist` directories so host builds do not leak into the image. Build the image from the checkout root:

```bash
docker build -t mupi-sandbox -f Dockerfile.mupi .
```

### Start mupi

From the working folder you want mupi to access, run:

```bash
docker run --rm -it \
  -e DEEPSEEK_API_KEY \
  -v "$PWD:/workspace" \
  -v mupi-agent-home:/root/.mupi/agent \
  mupi-sandbox
```

Replace `DEEPSEEK_API_KEY` with the credential required by your provider. The named `mupi-agent-home` volume keeps container-local settings, credentials, and sessions between runs.

Do not mount the host's `~/.mupi/agent` unless the container should have access to your host mupi configuration and credentials.

### Verify the workspace

Inside mupi, run:

```text
!pwd
```

The command should report `/workspace`. Changes under `/workspace` write through to the mounted host folder. Remove the bind mount or use a read-only mount when that is not acceptable.

## Use another sandbox

Any container, virtual machine, or sandbox that can run Node.js can host mupi. Build mupi inside it as in the Dockerfile above, then apply the guidance in [Decide what mupi can access](#decide-what-mupi-can-access). Third-party sandbox integrations that ship the original pi, such as Docker Sandboxes or OpenShell images, do not provide mupi.

## Route tools through Gondolin

[Gondolin](https://github.com/earendil-works/gondolin) is a local Linux micro-VM. Its example extension keeps the mupi process and file-based provider credentials on the host while routing the built-in tools and user `!` commands into the VM.

Commands inside the VM inherit the host process environment. Provider keys supplied through environment variables can therefore be visible inside the VM. Do not use this pattern as a credential boundary unless you remove sensitive variables or change the extension's environment handling.

Gondolin requires Node.js 23.6 or newer and QEMU installed through your operating-system package manager.

### Install the extension

From a mupi source checkout:

```bash
mkdir -p ~/.mupi/agent/extensions
cp -R packages/coding-agent/examples/extensions/gondolin ~/.mupi/agent/extensions/gondolin
cd ~/.mupi/agent/extensions/gondolin
npm install --ignore-scripts
```

### Start mupi

Run mupi from the working folder you want mounted:

```bash
cd /path/to/working-folder
mupi -e ~/.mupi/agent/extensions/gondolin
```

The extension mounts the host working folder at `/workspace` in the VM and overrides `read`, `write`, `edit`, `bash`, `grep`, `find`, and `ls`. File changes under `/workspace` write through to the host.

Other extension tools still run on the host unless they explicitly delegate their operations. Review the [Gondolin example](../examples/extensions/gondolin/) before adding tools that could bypass the VM boundary.
