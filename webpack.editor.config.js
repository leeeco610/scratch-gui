const path = require('path');
const {execSync} = require('child_process');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const ScratchWebpackConfigBuilder = require('scratch-webpack-configuration');

const packageJson = require('./package.json');

let gitCommit = process.env.U1_GIT_COMMIT || '';
if (!gitCommit) {
    try {
        gitCommit = execSync('git rev-parse --short=12 HEAD').toString().trim();
    } catch (e) { /* ignore */ }
}

let vmVersion = process.env.U1_VM_VERSION || '';
if (!vmVersion) {
    try {
        const fs = require('fs');
        vmVersion = JSON.parse(
            fs.readFileSync(path.join(__dirname, 'node_modules', 'scratch-vm', 'package.json'), 'utf8')
        ).version;
    } catch (e) { /* ignore */ }
}

class U1VersionJsonPlugin {
    apply (compiler) {
        compiler.hooks.thisCompilation.tap('U1VersionJsonPlugin', compilation => {
            compilation.hooks.processAssets.tap(
                {name: 'U1VersionJsonPlugin', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL},
                () => {
                    const info = {
                        protocolVersion: 1,
                        version: packageJson.version,
                        gitCommit,
                        vmVersion,
                        builtAt: new Date().toISOString()
                    };
                    compilation.emitAsset(
                        'version.json',
                        new webpack.sources.RawSource(JSON.stringify(info, null, 2))
                    );
                }
            );
        });
    }
}

const baseConfig = new ScratchWebpackConfigBuilder(
    {
        rootPath: path.resolve(__dirname),
        enableReact: true,
        shouldSplitChunks: false
    })
    .setTarget('browserslist')
    .merge({
        output: {
            assetModuleFilename: 'static/assets/[name].[hash][ext][query]'
        },
        resolve: {
            fallback: {
                Buffer: require.resolve('buffer/'),
                stream: require.resolve('stream-browserify')
            }
        }
    })
    .addModuleRule({
        test: /\.(svg|png|wav|mp3|gif|jpg)$/,
        resourceQuery: /^$/, // reject any query string
        type: 'asset'
    })
    .addPlugin(new webpack.DefinePlugin({
        'process.env.DEBUG': Boolean(process.env.DEBUG),
        'process.env.GA_ID': `"${process.env.GA_ID || 'UA-000000-01'}"`,
        'process.env.GTM_ENV_AUTH': `"${process.env.GTM_ENV_AUTH || ''}"`,
        'process.env.GTM_ID': process.env.GTM_ID ? `"${process.env.GTM_ID}"` : null
    }))
    .addPlugin(new CopyWebpackPlugin({
        patterns: [
            {
                from: 'node_modules/scratch-blocks/media',
                to: 'static/blocks-media/default'
            },
            {
                from: 'node_modules/scratch-blocks/media',
                to: 'static/blocks-media/high-contrast'
            },
            {
                from: 'src/lib/themes/high-contrast/blocks-media',
                to: 'static/blocks-media/high-contrast',
                force: true
            },
            {
                context: 'node_modules/scratch-vm/dist/web',
                from: 'extension-worker.{js,js.map}',
                noErrorOnMissing: true
            },
            {
                from: 'static',
                to: 'static'
            },
            {
                from: 'src/lib/libraries/*.json',
                to: 'libraries',
                flatten: true
            }
        ]
    }));

const editorConfig = baseConfig.clone()
    .merge({
        entry: {
            editor: './src/editor/index.jsx',
            player: './src/editor/player.jsx'
        },
        output: {
            path: path.resolve(__dirname, 'dist-editor')
        }
    })
    .addPlugin(new HtmlWebpackPlugin({
        chunks: ['editor'],
        filename: 'editor.html',
        template: 'src/editor/index.ejs',
        title: 'U1 Scratch 编辑器'
    }))
    .addPlugin(new HtmlWebpackPlugin({
        chunks: ['player'],
        filename: 'player.html',
        template: 'src/editor/index.ejs',
        title: 'U1 Scratch 作品预览'
    }))
    .addPlugin(new U1VersionJsonPlugin());

module.exports = editorConfig.get();
