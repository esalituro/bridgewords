# BridgeWords

A local word game. Fill a growing bridge with words, slide those words through gaps, and keep the empty slots under the collapse line.

## Play from source

```bash
npm install
npm run dev
```

Then open the local URL Vite prints.

## Give it to a tester

The game can be built as a Docker image and run in a browser. No Node install is required on the tester's machine.

```bash
docker compose up --build
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080).

After the image is published from GitHub, a tester can also download and run it:

```bash
docker pull ghcr.io/esalituro/bridgewords:latest
docker run --rm -p 8080:80 ghcr.io/esalituro/bridgewords:latest
```

## Test

```bash
npm test
```

## Rules

See [RULES.md](RULES.md).

The prototype dictionary is ENABLE, a public-domain word-game list. Credit: Alan Beale and the ENABLE contributors.
