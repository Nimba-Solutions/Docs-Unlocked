# Host documentation outside Salesforce

Use an HTTPS host that you control. Anyone who can read the hosted files can read the documentation, even if Salesforce hides parts of a page.

1. Put Markdown pages in section folders under `public/content/`. For example, `public/content/01.guide/01.setup.md` becomes `/guide/setup`. Put shared assets in `public/media/` and reference them as `![Setup](/media/setup.png)`.
2. Run `npm run build:external`. Upload the contents of `dist-external/` to the host, keeping the `content/` and `media/` folders together. The build generates `content/manifest.yaml` for navigation. Rebuild and publish it when pages change.
3. Allow cross-origin GET requests from your Lightning or Experience Cloud origin on the host. In Salesforce Setup, add the host to **Trusted URLs**. Enable **connect-src** for the manifest and Markdown, **img-src** for images and **media-src** for video.
4. In Lightning App Builder or Experience Builder, clear **Doc Source Name** and enter the parent folder in **Content Base URL**. For example, if the manifest is at `https://docs.example.com/help/content/manifest.yaml`, enter `https://docs.example.com/help`. Save the page and publish it if required.

The browser fetches the manifest and Markdown without credentials. If the host fails, readers see an error. To switch back to the ZIP, clear **Content Base URL** and set **Static Resource Name**. A **Doc Source Name** always takes priority.
