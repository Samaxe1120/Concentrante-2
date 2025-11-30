// Complete Updated Popup JavaScript for Focus Assistant Chrome Extension
console.log('🚀 Focus Assistant starting...');

// Debug Chrome API availability immediately
console.log('Chrome object:', typeof chrome);
console.log('Chrome tabs:', typeof chrome?.tabs);
console.log('Chrome runtime:', typeof chrome?.runtime);

class FocusAssistant {
    constructor() {
        console.log('🎯 FocusAssistant constructor');
        this.tabs = [];
        this.duplicates = [];
        this.focusMode = false;
        this.allowedTabIds = []; // Changed from single ID to array
        this.selectedTabIds = new Set(); // For tab selection UI
        this.init();
    }

    async init() {
        console.log('🔄 Initializing...');
        try {
            await this.loadTabs();
            await this.loadFocusModeState(); // Load stored focus mode state
            this.setupEventListeners();
            this.updateStats();
            console.log('✅ Initialization complete');
        } catch (error) {
            console.error('❌ Initialization failed:', error);
        }
    }

    async loadTabs() {
        console.log('📥 Loading tabs...');
        
        // Method 1: Try async/await method
        try {
            await this.loadTabsAsync();
            return;
        } catch (error) {
            console.warn('⚠️ Async method failed:', error.message);
        }

        // Method 2: Try callback method
        try {
            await this.loadTabsCallback();
            return;
        } catch (error) {
            console.warn('⚠️ Callback method failed:', error.message);
        }

        // Method 3: Try with setTimeout delay
        try {
            await this.loadTabsDelayed();
            return;
        } catch (error) {
            console.error('❌ All methods failed:', error.message);
            this.showError('Unable to access Chrome tabs. Please check extension permissions.');
        }
    }

    async loadTabsAsync() {
        console.log('🔍 Trying async method...');
        
        if (!chrome) {
            throw new Error('Chrome API not available - not in extension context');
        }
        
        if (!chrome.tabs) {
            throw new Error('Chrome tabs API not available - check permissions');
        }

        if (!chrome.tabs.query) {
            throw new Error('Chrome tabs.query not available');
        }

        const tabs = await chrome.tabs.query({});
        console.log('✅ Async method success:', tabs.length, 'tabs');
        
        this.processTabs(tabs);
    }

    async loadFocusModeState() {
        console.log('🔄 Loading focus mode state...');
        try {
            if (chrome.storage && chrome.storage.local) {
                const result = await chrome.storage.local.get(['focusMode', 'allowedTabIds']);
                this.focusMode = result.focusMode || false;
                this.allowedTabIds = result.allowedTabIds || [];
                
                console.log('📊 Loaded focus mode state:', {
                    focusMode: this.focusMode,
                    allowedTabIds: this.allowedTabIds
                });
                
                // Update button to reflect stored state
                this.updateFocusModeButton();
            }
        } catch (error) {
            console.error('Error loading focus mode state:', error);
        }
    }

    updateFocusModeButton() {
        const btn = document.getElementById('focusModeBtn');
        if (!btn) return;

        if (this.focusMode) {
            btn.textContent = '🔓 Disable Focus Mode';
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-danger');
            
            // Add visual indicator that focus mode is active
            btn.style.boxShadow = '0 0 0 2px rgba(220, 53, 69, 0.3)';
            
            // Update text to show number of focused tabs
            if (this.allowedTabIds.length > 0) {
                btn.textContent = `🔓 Disable Focus Mode (${this.allowedTabIds.length} tabs)`;
            }
        } else {
            btn.textContent = '🧘 Enable Focus Mode';
            btn.classList.remove('btn-danger');
            btn.classList.add('btn-primary');
            
            // Remove the visual indicator
            btn.style.boxShadow = '';
        }
    }

    async loadTabsCallback() {
        console.log('🔍 Trying callback method...');
        
        return new Promise((resolve, reject) => {
            if (!chrome || !chrome.tabs) {
                reject(new Error('Chrome tabs API not available for callback method'));
                return;
            }

            chrome.tabs.query({}, (tabs) => {
                if (chrome.runtime.lastError) {
                    console.error('Chrome runtime error:', chrome.runtime.lastError);
                    reject(new Error(`Chrome runtime error: ${chrome.runtime.lastError.message}`));
                    return;
                }
                
                console.log('✅ Callback method success:', tabs.length, 'tabs');
                this.processTabs(tabs);
                resolve(tabs);
            });
        });
    }

    async loadTabsDelayed() {
        console.log('🔍 Trying delayed method...');
        
        // Wait a bit for extension context to fully load
        await new Promise(resolve => setTimeout(resolve, 100));
        
        if (!chrome || !chrome.tabs) {
            throw new Error('Chrome tabs API still not available after delay');
        }

        const tabs = await chrome.tabs.query({});
        console.log('✅ Delayed method success:', tabs.length, 'tabs');
        
        this.processTabs(tabs);
    }

    processTabs(tabs) {
        console.log('🔄 Processing', tabs.length, 'tabs...');
        
        if (!Array.isArray(tabs)) {
            console.error('❌ Invalid tabs data:', tabs);
            this.showError('Invalid tab data received');
            return;
        }

        this.tabs = tabs;
        
        // Log sample tab for debugging
        if (tabs.length > 0) {
            console.log('📋 Sample tab:', {
                id: tabs[0].id,
                title: tabs[0].title,
                url: tabs[0].url,
                active: tabs[0].active
            });
        }
        
        this.findDuplicates();
        this.renderTabs();
        this.updateStats();
        
        console.log('✅ Tabs processed successfully');
    }

    findDuplicates() {
        console.log('🔍 Finding duplicates...');
        const urlMap = new Map();
        this.duplicates = [];

        this.tabs.forEach(tab => {
            try {
                // Skip chrome:// and extension:// URLs
                if (tab.url.startsWith('chrome://') || 
                    tab.url.startsWith('extension://') || 
                    tab.url.startsWith('chrome-extension://')) {
                    return;
                }
                
                const urlObj = new URL(tab.url);
                const normalizedUrl = urlObj.origin + urlObj.pathname;
                
                if (urlMap.has(normalizedUrl)) {
                    this.duplicates.push(tab);
                    const existingTab = urlMap.get(normalizedUrl);
                    if (!this.duplicates.some(dupTab => dupTab.id === existingTab.id)) {
                        this.duplicates.push(existingTab);
                    }
                } else {
                    urlMap.set(normalizedUrl, tab);
                }
            } catch (error) {
                console.log('⚠️ Skipping invalid URL:', tab.url);
            }
        });
        
        console.log('📊 Found', this.duplicates.length, 'duplicates');
    }

    renderTabs() {
        console.log('🎨 Rendering tabs...');
        const tabsList = document.getElementById('tabsList');
        
        if (!tabsList) {
            console.error('❌ tabsList element not found');
            return;
        }
        
        if (this.tabs.length === 0) {
            tabsList.innerHTML = '<div class="loading">No tabs found</div>';
            return;
        }

        const tabsHTML = this.tabs.map(tab => this.createTabElement(tab)).join('');
        tabsList.innerHTML = tabsHTML;
        
        console.log('✅ Rendered', this.tabs.length, 'tabs');
    }

    createTabElement(tab) {
        const isDuplicate = this.duplicates.some(dupTab => dupTab.id === tab.id);
        const isActive = tab.active;
        const isFocusTab = this.focusMode && this.allowedTabIds.includes(tab.id);
        
        let tabClasses = 'tab-item';
        if (isActive) tabClasses += ' active';
        if (isFocusTab) tabClasses += ' focus-selected';
        
        return `
            <div class="${tabClasses}" data-tab-id="${tab.id}" ${isFocusTab ? 'style="border-left: 4px solid #28a745; background-color: rgba(40, 167, 69, 0.05);"' : ''}>
                <div class="tab-info">
                    <div class="tab-title" title="${this.escapeHtml(tab.title || 'Untitled')}">
                        ${isDuplicate ? '🔄 ' : ''}${isActive ? '👁️ ' : ''}${isFocusTab ? '🎯 ' : ''}${this.escapeHtml(tab.title || 'Untitled')}
                    </div>
                    <div class="tab-url" title="${tab.url}">${this.formatUrl(tab.url)}</div>
                </div>
                <button class="tab-close" data-tab-id="${tab.id}" title="Close tab">×</button>
            </div>
        `;
    }

    setupEventListeners() {
        console.log('🎧 Setting up event listeners...');
        
        // Tab click to switch
        document.addEventListener('click', async (e) => {
            if (e.target.closest('.tab-item') && !e.target.closest('.tab-close')) {
                const tabId = parseInt(e.target.closest('.tab-item').dataset.tabId);
                console.log('🔄 Switching to tab:', tabId);
                await this.switchToTab(tabId);
            }
        });

        // Tab close buttons
        document.addEventListener('click', async (e) => {
            if (e.target.classList.contains('tab-close')) {
                e.stopPropagation();
                const tabId = parseInt(e.target.dataset.tabId);
                console.log('❌ Closing tab:', tabId);
                await this.closeTab(tabId);
            }
        });

        // Button event listeners with null checks
        const focusModeBtn = document.getElementById('focusModeBtn');
        const selectTabsBtn = document.getElementById('selectTabsBtn');
        const closeDuplicatesBtn = document.getElementById('closeDuplicatesBtn');
        const organizeTabsBtn = document.getElementById('organizeTabsBtn');
        const closeAllBtn = document.getElementById('closeAllBtn');
        const optionsLink = document.getElementById('optionsLink');
        
        if (focusModeBtn) {
            focusModeBtn.addEventListener('click', () => this.toggleFocusMode());
        }
        
        if (selectTabsBtn) {
            selectTabsBtn.addEventListener('click', () => this.openTabSelection());
        }
        
        if (closeDuplicatesBtn) {
            closeDuplicatesBtn.addEventListener('click', () => this.closeDuplicateTabs());
        }
        
        if (organizeTabsBtn) {
            organizeTabsBtn.addEventListener('click', () => this.organizeTabs());
        }
        
        if (closeAllBtn) {
            closeAllBtn.addEventListener('click', () => this.closeAllTabs());
        }
        
        if (optionsLink) {
            optionsLink.addEventListener('click', (e) => {
                e.preventDefault();
                // For now, just show a message since we don't have an options page
                alert('Settings page coming soon! For now, use the extension popup controls.');
            });
        }

        // Modal event listeners
        this.setupModalEventListeners();
        
        console.log('✅ Event listeners set up');
    }

    async switchToTab(tabId) {
        try {
            if (chrome.tabs && chrome.tabs.update) {
                await chrome.tabs.update(tabId, { active: true });
                const tab = await chrome.tabs.get(tabId);
                if (chrome.windows && chrome.windows.update) {
                    await chrome.windows.update(tab.windowId, { focused: true });
                }
                window.close();
            }
        } catch (error) {
            console.error('Error switching to tab:', error);
        }
    }

    async closeTab(tabId) {
        try {
            if (chrome.tabs && chrome.tabs.remove) {
                await chrome.tabs.remove(tabId);
                this.tabs = this.tabs.filter(tab => tab.id !== tabId);
                this.findDuplicates();
                this.renderTabs();
                this.updateStats();
            }
        } catch (error) {
            console.error('Error closing tab:', error);
        }
    }

    async closeDuplicateTabs() {
        if (this.duplicates.length === 0) {
            this.showNotification('No duplicate tabs found', 'info');
            return;
        }

        try {
            const urlMap = new Map();
            const tabsToClose = [];

            this.tabs.forEach(tab => {
                try {
                    if (tab.url.startsWith('chrome://') || 
                        tab.url.startsWith('extension://') || 
                        tab.url.startsWith('chrome-extension://')) {
                        return;
                    }
                    
                    const urlObj = new URL(tab.url);
                    const normalizedUrl = urlObj.origin + urlObj.pathname;
                    
                    if (urlMap.has(normalizedUrl)) {
                        tabsToClose.push(tab.id);
                    } else {
                        urlMap.set(normalizedUrl, tab);
                    }
                } catch (error) {
                    // Skip invalid URLs
                }
            });

            if (tabsToClose.length > 0 && chrome.tabs && chrome.tabs.remove) {
                await chrome.tabs.update(allowedTabs[0].id, { active: true });
                this.showNotification(`Closed ${tabsToClose.length} duplicate tabs`, 'success');
                await this.loadTabs();
            }
        } catch (error) {
            console.error('Error closing duplicates:', error);
            this.showNotification('Error closing duplicate tabs', 'error');
        }
    }

    async organizeTabs() {
        try {
            const domainGroups = new Map();
            
            this.tabs.forEach(tab => {
                try {
                    let domain;
                    if (tab.url.startsWith('chrome://')) {
                        domain = 'chrome://';
                    } else if (tab.url.startsWith('extension://') || tab.url.startsWith('chrome-extension://')) {
                        domain = 'extensions';
                    } else {
                        domain = new URL(tab.url).hostname;
                    }
                    
                    if (!domainGroups.has(domain)) {
                        domainGroups.set(domain, []);
                    }
                    domainGroups.get(domain).push(tab);
                } catch (error) {
                    // Skip invalid URLs
                }
            });

            if (chrome.tabs && chrome.tabs.move) {
                let index = 0;
                for (const [domain, tabs] of domainGroups.entries()) {
                    for (const tab of tabs) {
                        try {
                            await chrome.tabs.move(tab.id, { index: index });
                            index++;
                        } catch (error) {
                            console.log('Could not move tab:', tab.id, error);
                        }
                    }
                }

                this.showNotification('Tabs organized by domain', 'success');
                await this.loadTabs();
            }
        } catch (error) {
            console.error('Error organizing tabs:', error);
            this.showNotification('Error organizing tabs', 'error');
        }
    }

    async closeAllTabs() {
        if (!confirm('Are you sure you want to close all tabs except this one?')) {
            return;
        }

        try {
            if (chrome.tabs && chrome.tabs.query && chrome.tabs.remove) {
                const currentTab = await chrome.tabs.query({ active: true, currentWindow: true });
                const tabsToClose = this.tabs
                    .filter(tab => tab.id !== currentTab[0].id)
                    .map(tab => tab.id);

                if (tabsToClose.length > 0) {
                    await chrome.tabs.remove(tabsToClose);
                    this.showNotification(`Closed ${tabsToClose.length} tabs`, 'success');
                    await this.loadTabs();
                }
            }
        } catch (error) {
            console.error('Error closing all tabs:', error);
            this.showNotification('Error closing tabs', 'error');
        }
    }

    async toggleFocusMode() {
        console.log('🧘 Toggling focus mode from:', this.focusMode);
        
        if (this.focusMode) {
            // Disable focus mode
            this.focusMode = false;
            this.allowedTabIds = [];
            
            if (chrome.storage) {
                await chrome.storage.local.set({ 
                    focusMode: false, 
                    allowedTabIds: [] 
                });
            }
            
            this.showNotification('Focus mode disabled', 'info');
        } else {
            // If no tabs selected, open selection modal
            if (this.allowedTabIds.length === 0) {
                this.openTabSelection();
                return;
            }
            
            // Enable focus mode with previously selected tabs
            await this.enableFocusMode(this.allowedTabIds);
        }
        
        // Update button appearance
        this.updateFocusModeButton();
        this.renderTabs(); // Re-render to show focus indicators
        this.updateStats();
        
        console.log('✅ Focus mode toggled to:', this.focusMode);
    }

    openTabSelection() {
        console.log('📋 Opening tab selection modal');
        const modal = document.getElementById('tabSelectionModal');
        if (!modal) return;
        
        // Reset selected tabs to current focus tabs
        this.selectedTabIds.clear();
        this.allowedTabIds.forEach(id => this.selectedTabIds.add(id));
        
        this.renderSelectableTabs();
        modal.style.display = 'flex';
        
        // Focus on the modal for keyboard navigation
        modal.focus();
    }

    setupModalEventListeners() {
        // Modal control buttons
        const closeModal = document.getElementById('closeModal');
        const cancelSelection = document.getElementById('cancelSelection');
        const confirmSelection = document.getElementById('confirmSelection');
        const selectAllBtn = document.getElementById('selectAllBtn');
        const selectNoneBtn = document.getElementById('selectNoneBtn');
        const selectCurrentBtn = document.getElementById('selectCurrentBtn');
        const modal = document.getElementById('tabSelectionModal');
        
        if (closeModal) {
            closeModal.addEventListener('click', () => this.closeTabSelection());
        }
        
        if (cancelSelection) {
            cancelSelection.addEventListener('click', () => this.closeTabSelection());
        }
        
        if (confirmSelection) {
            confirmSelection.addEventListener('click', () => this.confirmTabSelection());
        }
        
        if (selectAllBtn) {
            selectAllBtn.addEventListener('click', () => this.selectAllTabs());
        }
        
        if (selectNoneBtn) {
            selectNoneBtn.addEventListener('click', () => this.selectNoTabs());
        }
        
        if (selectCurrentBtn) {
            selectCurrentBtn.addEventListener('click', () => this.selectCurrentTab());
        }
        
        // Close modal when clicking outside
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeTabSelection();
                }
            });
        }
        
        // Handle escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
                this.closeTabSelection();
            }
        });
    }

    renderSelectableTabs() {
        const container = document.getElementById('selectableTabsList');
        if (!container) return;
        
        const selectableTabsHTML = this.tabs.map(tab => this.createSelectableTabElement(tab)).join('');
        container.innerHTML = selectableTabsHTML;
        
        this.updateSelectionCount();
        
        // Add click handlers for selectable tabs
        container.addEventListener('click', (e) => {
            const tabItem = e.target.closest('.selectable-tab-item');
            if (tabItem) {
                const tabId = parseInt(tabItem.dataset.tabId);
                this.toggleTabSelection(tabId);
            }
        });
    }

    createSelectableTabElement(tab) {
        const isSelected = this.selectedTabIds.has(tab.id);
        
        return `
            <div class="selectable-tab-item ${isSelected ? 'selected' : ''}" data-tab-id="${tab.id}">
                <div class="tab-checkbox ${isSelected ? 'checked' : ''}"></div>
                <div class="selectable-tab-info">
                    <div class="selectable-tab-title" title="${this.escapeHtml(tab.title || 'Untitled')}">
                        ${tab.active ? '👁️ ' : ''}${this.escapeHtml(tab.title || 'Untitled')}
                    </div>
                    <div class="selectable-tab-url" title="${tab.url}">${this.formatUrl(tab.url)}</div>
                </div>
            </div>
        `;
    }

    toggleTabSelection(tabId) {
        if (this.selectedTabIds.has(tabId)) {
            this.selectedTabIds.delete(tabId);
        } else {
            this.selectedTabIds.add(tabId);
        }
        
        // Update visual state
        const tabItem = document.querySelector(`[data-tab-id="${tabId}"].selectable-tab-item`);
        const checkbox = tabItem?.querySelector('.tab-checkbox');
        
        if (tabItem && checkbox) {
            if (this.selectedTabIds.has(tabId)) {
                tabItem.classList.add('selected');
                checkbox.classList.add('checked');
            } else {
                tabItem.classList.remove('selected');
                checkbox.classList.remove('checked');
            }
        }
        
        this.updateSelectionCount();
    }

    selectAllTabs() {
        this.selectedTabIds.clear();
        this.tabs.forEach(tab => this.selectedTabIds.add(tab.id));
        this.renderSelectableTabs();
    }

    selectNoTabs() {
        this.selectedTabIds.clear();
        this.renderSelectableTabs();
    }

    selectCurrentTab() {
        this.selectedTabIds.clear();
        const currentTab = this.tabs.find(tab => tab.active);
        if (currentTab) {
            this.selectedTabIds.add(currentTab.id);
        }
        this.renderSelectableTabs();
    }

    updateSelectionCount() {
        const count = this.selectedTabIds.size;
        const container = document.getElementById('selectableTabsList');
        if (!container) return;
        
        // Remove existing count if any
        const existingCount = container.parentElement.querySelector('.selection-count');
        if (existingCount) {
            existingCount.remove();
        }
        
        // Add new count
        const countElement = document.createElement('div');
        countElement.className = 'selection-count';
        countElement.textContent = `${count} tab${count !== 1 ? 's' : ''} selected`;
        container.parentElement.insertBefore(countElement, container);
        
        // Update confirm button
        const confirmBtn = document.getElementById('confirmSelection');
        if (confirmBtn) {
            confirmBtn.disabled = count === 0;
            confirmBtn.textContent = count === 0 ? 'Select at least one tab' : `Enable Focus Mode (${count} tabs)`;
        }
    }

    async confirmTabSelection() {
        if (this.selectedTabIds.size === 0) {
            this.showNotification('Please select at least one tab', 'error');
            return;
        }
        
        const selectedTabIds = Array.from(this.selectedTabIds);
        await this.enableFocusMode(selectedTabIds);
        this.closeTabSelection();
    }

    async enableFocusMode(tabIds) {
        try {
            this.focusMode = true;
            this.allowedTabIds = tabIds;
            
            if (chrome.storage) {
                await chrome.storage.local.set({ 
                    focusMode: true, 
                    allowedTabIds: tabIds 
                });
            }
            
            // Send message to background script to enforce focus mode
            if (chrome.runtime) {
                try {
                    await chrome.runtime.sendMessage({
                        type: 'setFocusMode',
                        enabled: true,
                        allowedTabIds: tabIds
                    });
                } catch (error) {
                    console.log('Could not communicate with background script:', error);
                }
            }
            
            this.showNotification(`Focus mode enabled with ${tabIds.length} tab${tabIds.length !== 1 ? 's' : ''}`, 'success');
            this.updateFocusModeButton();
            this.renderTabs();
            this.updateStats();
        } catch (error) {
            console.error('Error enabling focus mode:', error);
            this.showNotification('Error enabling focus mode', 'error');
        }
    }

    closeTabSelection() {
        const modal = document.getElementById('tabSelectionModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    updateStats() {
        console.log('📊 Updating stats...');
        const totalTabsEl = document.getElementById('totalTabs');
        const activeTabsEl = document.getElementById('activeTabs');
        const duplicateTabsEl = document.getElementById('duplicateTabs');
        
        if (totalTabsEl) totalTabsEl.textContent = this.tabs.length;
        if (activeTabsEl) {
            const activeCount = this.tabs.filter(tab => tab.active).length;
            activeTabsEl.textContent = activeCount;
            
            // Add visual indicator if focus mode is active
            if (this.focusMode) {
                activeTabsEl.style.color = '#dc3545';
                activeTabsEl.parentElement.style.background = 'rgba(220, 53, 69, 0.1)';
            } else {
                activeTabsEl.style.color = '';
                activeTabsEl.parentElement.style.background = '';
            }
        }
        if (duplicateTabsEl) duplicateTabsEl.textContent = this.duplicates.length;
        
        console.log('📊 Stats:', {
            total: this.tabs.length,
            active: this.tabs.filter(tab => tab.active).length,
            duplicates: this.duplicates.length,
            focusMode: this.focusMode
        });
    }

    formatUrl(url) {
        try {
            if (url.startsWith('chrome://')) {
                return 'chrome://' + url.split('chrome://')[1].split('/')[0];
            }
            if (url.startsWith('extension://') || url.startsWith('chrome-extension://')) {
                return 'Extension Page';
            }
            
            const urlObj = new URL(url);
            let formatted = urlObj.hostname;
            if (urlObj.pathname !== '/') {
                formatted += urlObj.pathname;
            }
            return formatted;
        } catch (error) {
            return url.length > 50 ? url.substring(0, 50) + '...' : url;
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showNotification(message, type = 'info') {
        console.log(`📢 Notification (${type}):`, message);
        try {
            if (chrome.notifications && chrome.notifications.create) {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: 'Focus Assistant',
                    message: message
                });
            } else {
                console.log(`Notification: ${message}`);
            }
        } catch (error) {
            console.log(`Notification: ${message}`);
        }
    }

    showError(message) {
        console.error('🚨 Error:', message);
        const tabsList = document.getElementById('tabsList');
        if (tabsList) {
            tabsList.innerHTML = `
                <div class="loading" style="color: #dc3545;">
                    ❌ ${message}
                    <br><br>
                    <small>Check browser console for details</small>
                </div>
            `;
        }
    }
}

// Enhanced initialization with better error handling
document.addEventListener('DOMContentLoaded', () => {
    console.log('📋 DOM loaded');
    
    // Check if we're in the right context
    if (typeof chrome === 'undefined') {
        console.error('❌ Not in Chrome extension context');
        document.getElementById('tabsList').innerHTML = `
            <div class="loading" style="color: #dc3545;">
                ❌ Not in Chrome extension context
            </div>
        `;
        return;
    }
    
    console.log('✅ Starting Focus Assistant...');
    new FocusAssistant();
});

// Fallback initialization
if (document.readyState !== 'loading') {
    console.log('📋 DOM already ready');
    new FocusAssistant();
}