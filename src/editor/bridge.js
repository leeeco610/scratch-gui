/* U1 fork: 宿主（父页面 iframe）与 Scratch 编辑器之间的 postMessage 桥。协议见接入方案 4.3。 */

export const PROTOCOL_VERSION = 1;
export const EDITOR_SOURCE = 'u1-scratch-editor';
export const HOST_SOURCE = 'u1-host';
export const MAX_SB3_BYTES = 5 * 1024 * 1024;

const ALLOWED_HOST_TYPES = ['load', 'export', 'reset', 'greenFlag', 'stop', 'sample-state'];

const getHostOriginFromQuery = () => {
    try {
        const param = new URLSearchParams(window.location.search).get('hostOrigin');
        if (param) return new URL(param).origin;
    } catch (e) { /* ignore invalid param */ }
    return '';
};

const getHostOrigin = () => {
    const fromQuery = getHostOriginFromQuery();
    if (fromQuery) return fromQuery;
    try {
        if (document.referrer) return new URL(document.referrer).origin;
    } catch (e) { /* ignore invalid referrer */ }
    return '';
};

export default class EditorBridge {
    constructor ({version = '', vmVersion = '', readOnly = false} = {}) {
        this.version = version;
        this.vmVersion = vmVersion;
        this.readOnly = readOnly;
        this.vm = null;
        this.hostOrigin = getHostOrigin();
        this.lastOrigin = '';
        this.lastSb3 = null;
        this.dirtyTimer = null;
        this.ignoreDirtyUntil = 0;
        this.attach = this.attach.bind(this);
        this.handleMessage = this.handleMessage.bind(this);
        this.handleProjectChanged = this.handleProjectChanged.bind(this);
    }

    attach (vm) {
        this.vm = vm;
        window.addEventListener('message', this.handleMessage);
        if (vm && typeof vm.on === 'function') {
            vm.on('PROJECT_CHANGED', this.handleProjectChanged);
        }
        this.post({
            type: 'ready',
            protocolVersion: PROTOCOL_VERSION,
            version: this.version,
            vmVersion: this.vmVersion
        });
    }

    post (payload, transfer) {
        const target = window.parent;
        if (!target || target === window) return;
        const targetOrigin = this.hostOrigin || this.lastOrigin || '*';
        const message = Object.assign({source: EDITOR_SOURCE}, payload);
        try {
            target.postMessage(message, targetOrigin, transfer || []);
        } catch (e) { /* parent may be gone */ }
    }

    error (code, message) {
        this.post({type: 'error', code, message: String(message || '').slice(0, 200)});
    }

    handleMessage (event) {
        if (event.source !== window.parent) return;
        if (this.hostOrigin && event.origin !== this.hostOrigin) return;
        const data = event.data;
        if (!data || typeof data !== 'object' || data.source !== HOST_SOURCE) return;
        if (ALLOWED_HOST_TYPES.indexOf(data.type) === -1) return;
        if (event.origin) this.lastOrigin = event.origin;

        switch (data.type) {
        case 'load':
            this.load(data);
            break;
        case 'export':
            this.exportSb3(data.requestId);
            break;
        case 'reset':
            this.reset();
            break;
        case 'greenFlag':
            if (this.vm) {
                this.vm.start();
                this.vm.greenFlag();
            }
            break;
        case 'stop':
            if (this.vm) this.vm.stopAll();
            break;
        default:
            break;
        }
    }

    load (data) {
        const sb3 = data.sb3;
        if (sb3 === null || typeof sb3 === 'undefined') {
            this.lastSb3 = null;
            this.post({type: 'dirty', dirty: false});
            return;
        }
        if (!(sb3 instanceof ArrayBuffer) || sb3.byteLength > MAX_SB3_BYTES) {
            this.error('LOAD_FAILED', 'invalid sb3 payload');
            return;
        }
        if (!this.vm) {
            this.error('LOAD_FAILED', 'vm not ready');
            return;
        }
        this.lastSb3 = sb3.slice(0);
        this.ignoreDirtyUntil = Date.now() + 1500;
        this.vm.stopAll();
        this.vm.loadProject(sb3)
            .then(() => {
                this.post({type: 'dirty', dirty: false});
            })
            .catch(err => {
                this.error('LOAD_FAILED', err && err.message);
            });
    }

    exportSb3 (requestId) {
        if (!this.vm) {
            this.error('EXPORT_FAILED', 'vm not ready');
            return;
        }
        this.vm.saveProjectSb3()
            .then(blob => blob.arrayBuffer())
            .then(buffer => {
                if (buffer.byteLength > MAX_SB3_BYTES) {
                    throw new Error('project too large');
                }
                const sb3 = buffer.slice(0, buffer.byteLength);
                this.post({type: 'export-result', requestId, sb3}, [sb3]);
            })
            .catch(err => {
                this.error('EXPORT_FAILED', err && err.message);
            });
    }

    reset () {
        if (!this.vm) return;
        this.vm.stopAll();
        if (this.lastSb3) {
            this.load({sb3: this.lastSb3.slice(0)});
        } else {
            this.vm.greenFlag();
        }
    }

    handleProjectChanged () {
        if (Date.now() < this.ignoreDirtyUntil) return;
        clearTimeout(this.dirtyTimer);
        this.dirtyTimer = setTimeout(() => {
            this.post({type: 'dirty', dirty: true});
        }, 300);
    }
}
