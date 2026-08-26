# 2nd-hand Vehicle Trend

An offline-friendly Nuxt SPA for comparing used vehicle appraisal price ranges across annual Thai price books. The browser reads a generated JSON dataset, so the deployed site does not need a backend.

## Setup

Install `mise`, then run the project tools through the repository configuration:

```sh
mise install
mise exec -- yarn install
mise exec -- yarn extract
```

The extractor reads PDFs from `price-source/` and writes `public/data/vehicle-prices.json`. It supports both table layouts present in the supplied reports.

## Development

```sh
mise exec -- yarn dev
```

Useful commands:

```sh
mise exec -- yarn format
mise exec -- yarn lint
mise exec -- yarn generate
mise exec -- yarn preview
```

## GitHub Pages

The workflow in `.github/workflows/deploy.yml` installs the pinned `mise` toolchain, extracts the PDF data, generates the static site, and deploys `.output/public` to GitHub Pages. The repository name is passed as Nuxt's base path so project pages work from `https://<account>.github.io/<repository>/`.

In the repository settings, set **Pages > Build and deployment > Source** to **GitHub Actions**.