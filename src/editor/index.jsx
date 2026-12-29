// Polyfills
import 'es6-object-assign/auto';
import 'core-js/fn/array/includes';
import 'core-js/fn/promise/finally';
import 'intl';

import React from 'react';
import ReactDOM from 'react-dom';
import {compose} from 'redux';

import AppStateHOC from '../lib/app-state-hoc.jsx';
import BrowserModalComponent from '../components/browser-modal/browser-modal.jsx';
import supportedBrowser from '../lib/supported-browser';
import GUI from '../containers/gui.jsx';
import EditorBridge from './bridge.js';

import styles from './editor.css';

const appTarget = document.createElement('div');
appTarget.className = styles.app;
document.body.appendChild(appTarget);

const loadVersionInfo = () => fetch('version.json', {cache: 'no-store'})
    .then(response => (response.ok ? response.json() : {}))
    .catch(() => ({}));

if (supportedBrowser()) {
    const WrappedGui = compose(AppStateHOC)(GUI);
    GUI.setAppElement(appTarget);
    loadVersionInfo().then(versionInfo => {
        const bridge = new EditorBridge({
            version: versionInfo.version || '',
            vmVersion: versionInfo.vmVersion || '',
            readOnly: false
        });
        window.__U1_SCRATCH_BRIDGE__ = bridge;
        const handleVmInit = bridge.attach;
        ReactDOM.render(
            <WrappedGui
                canCreateNew={false}
                canEditTitle={false}
                canRemix={false}
                canSave={false}
                canShare={false}
                enableCommunity={false}
                showComingSoon={false}
                onVmInit={handleVmInit}
            />,
            appTarget
        );
    });
} else {
    BrowserModalComponent.setAppElement(appTarget);
    const WrappedBrowserModalComponent = AppStateHOC(BrowserModalComponent, true /* localesOnly */);
    const handleBack = () => {};
    // eslint-disable-next-line react/jsx-no-bind
    ReactDOM.render(<WrappedBrowserModalComponent onBack={handleBack} />, appTarget);
}
