import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, matchesGlob, parse, relative, resolve } from 'node:path';
import { BaseTask } from '@db-lyon/flowkit';
import { NimbaError } from 'nimba';

type Options = {
    path: string;
    output?: string;
    exclude?: string | string[];
    include_meta?: boolean | string | number;
};

const metadata = `<?xml version="1.0" encoding="UTF-8"?>
<StaticResource xmlns="http://soap.sforce.com/2006/04/metadata">
    <cacheControl>Public</cacheControl>
    <contentType>application/zip</contentType>
</StaticResource>`;

export default class Zip extends BaseTask<Options> {
    get taskName() { return 'zip'; }

    static optionsSchema = {
        path: { type: 'string', required: true, minLength: 1, description: 'File or directory to compress.' },
        output: { type: 'string', minLength: 1, description: 'ZIP destination. Defaults to a sibling ZIP file.' },
        exclude: { type: ['string', 'array'], items: { type: 'string' }, description: 'Glob patterns as a list or comma-separated string.' },
        include_meta: { type: ['boolean', 'string', 'integer'], description: 'Write Salesforce static resource metadata.' },
    } satisfies NonNullable<typeof BaseTask.optionsSchema>;

    static outputs = {
        zip_path: { type: 'string', description: 'Absolute path to the ZIP file.' },
        meta_path: { type: 'string', description: 'Metadata path when include_meta is enabled.' },
    } satisfies NonNullable<typeof BaseTask.outputs>;

    async execute() {
        const { path, output, exclude = [], include_meta } = this.options;
        const source = resolve(this.ctx.projectDir, path);
        const info = await stat(source);
        if (!info.isFile() && !info.isDirectory()) {
            throw new NimbaError('INVALID_OPTIONS', 'Choose a regular file or directory.');
        }
        const directory = info.isDirectory();
        const stem = directory ? source : join(dirname(source), parse(source).name);
        const zip_path = output ? resolve(this.ctx.projectDir, output) : stem + '.zip';
        const meta_path = /^(true|1|yes)$/i.test(String(include_meta))
            ? join(dirname(zip_path), parse(zip_path).name + '.resource-meta.xml')
            : undefined;
        if (!relative(source, zip_path) || (meta_path && (!relative(source, meta_path) || !relative(zip_path, meta_path)))) {
            throw new NimbaError('INVALID_OPTIONS', 'Choose an output that does not overwrite the source.');
        }

        const patterns = (Array.isArray(exclude) ? exclude : exclude.split(','))
            .map(pattern => pattern.trim().replaceAll('\\', '/')).filter(Boolean);
        const { default: JSZip } = await import('jszip').catch(error => {
            if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
            throw new NimbaError('MISSING_DEPENDENCY', 'Run npm ci in Docs-Unlocked before running the zip task.');
        });
        const zip = new JSZip();
        async function add(file: string, name: string, isDirectory: boolean) {
            if (!relative(zip_path, file) || (meta_path && !relative(meta_path, file))) return;
            if (name && patterns.some(pattern => matchesGlob(name, pattern) || matchesGlob(basename(file), pattern))) return;
            if (isDirectory) {
                for (const entry of await readdir(file, { withFileTypes: true })) {
                    if (entry.isDirectory() || entry.isFile()) {
                        await add(join(file, entry.name), name ? name + '/' + entry.name : entry.name, entry.isDirectory());
                    }
                }
            } else {
                zip.file(name, await readFile(file), { createFolders: false });
            }
        }
        await add(source, directory ? '' : basename(source), directory);
        await mkdir(dirname(zip_path), { recursive: true });
        await writeFile(zip_path, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
        if (meta_path) await writeFile(meta_path, metadata);
        return { success: true, data: meta_path ? { zip_path, meta_path } : { zip_path } };
    }
}
