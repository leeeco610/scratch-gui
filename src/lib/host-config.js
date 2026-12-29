/*
 * U1 fork: 可配置的资源主机。
 *
 * 自托管 / 内网部署时不使用 Scratch 官方域名（assets.scratch.mit.edu、cdn.assets.scratch.mit.edu 等），
 * 默认值为空串（相对当前站点）；部署方可在页面加载前通过 window.U1_SCRATCH_CONFIG 覆盖：
 *   window.U1_SCRATCH_CONFIG = {assetHost: 'https://assets.example.com', libraryIconHost: '...', projectHost: ''};
 */
const getGlobalConfig = () => (
    (typeof window !== 'undefined' && window.U1_SCRATCH_CONFIG) || {}
);

const globalConfig = getGlobalConfig();
const assetHost = typeof globalConfig.assetHost === 'string' ? globalConfig.assetHost : '';
const projectHost = typeof globalConfig.projectHost === 'string' ? globalConfig.projectHost : '';
const libraryIconHost = typeof globalConfig.libraryIconHost === 'string' ?
    globalConfig.libraryIconHost :
    assetHost;

export default {
    assetHost,
    projectHost,
    libraryIconHost
};
