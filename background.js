// Complete Background Service Worker for Focus Assistant Chrome Extension (Persistent Reminder System)

class FocusAssistantBackground {
    constructor() {
        this.focusMode = false;
        this.allowedTabIds = []; // Array of allowed tab IDs
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadSettings();
    }

    setupEventListeners() {
        // Listen for tab activation (when user switches tabs)
        chrome.tabs.onActivated.addListener((activeInfo) => {
            this.handleTabActivation(activeInfo);
        });

        // Listen for tab creation
        chrome.tabs.onCreated.addListener((tab) => {
            this.handleTabCreated(tab);
        });

        // Listen for tab updates
        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            this.handleTabUpdated(tabId, changeInfo, tab);
        });

        // Listen for messages from popup or content scripts
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
        });

        // Listen for storage changes
        chrome.storage.onChanged.addListener((changes, namespace) => {
            this.handleStorageChanged(changes, namespace);
        });

        // Set up alarms for periodic cleanup
        chrome.alarms.onAlarm.addListener((alarm) => {
            this.handleAlarm(alarm);
        });

        // Create periodic cleanup alarm
        chrome.alarms.create('cleanup', { periodInMinutes: 30 });
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.local.get(['focusMode', 'allowedTabIds']);
            this.focusMode = result.focusMode || false;
            this.allowedTabIds = result.allowedTabIds || [];
            
            console.log('Focus Assistant loaded settings:', {
                focusMode: this.focusMode,
                allowedTabIds: this.allowedTabIds
            });
        } catch (error) {
            console.error('Error loading settings:', error);
        }
    }

    async handleTabActivation(activeInfo) {
        if (this.focusMode && this.allowedTabIds.length > 0 && !this.allowedTabIds.includes(activeInfo.tabId)) {
            // User is trying to switch to a non-allowed tab in focus mode
            console.log('Focus mode: User switched to non-allowed tab:', activeInfo.tabId);
            await this.enforceFocusMode(activeInfo.tabId);
        } else if (this.focusMode && this.allowedTabIds.includes(activeInfo.tabId)) {
            // User switched to an allowed tab - send welcome message
            console.log('Focus mode: User returned to allowed tab:', activeInfo.tabId);
            this.sendWelcomeBackMessage(activeInfo.tabId);
        }
    }

    async handleTabCreated(tab) {
        if (this.focusMode && this.allowedTabIds.length > 0) {
            console.log('Focus mode: New tab created:', tab.id);
            
            // Show gentle notification about new tab in focus mode
            chrome.notifications.create('new-tab-reminder', {
                type: 'basic',
                iconUrl: 'icons/icon48.png',
                title: 'Focus Mode Active 🎯',
                message: 'New tab detected. Remember, you\'re in focus mode!',
                priority: 1
            });
            
            // Wait a moment then start persistent reminders on the new tab
            setTimeout(async () => {
                try {
                    // Check if the new tab is still active and not in allowed list
                    const currentTab = await chrome.tabs.get(tab.id);
                    if (currentTab && currentTab.active && !this.allowedTabIds.includes(tab.id)) {
                        this.showPersistentReminder(tab.id);
                    }
                } catch (error) {
                    console.log('Could not check new tab status:', error);
                }
            }, 2000); // Give user time to see the notification
        }
    }

    async handleTabUpdated(tabId, changeInfo, tab) {
        // Handle tab updates if needed
        if (changeInfo.status === 'complete' && this.focusMode && !this.allowedTabIds.includes(tabId)) {
            console.log('Focus mode: Tab updated outside focus zone:', tabId);
            // Could implement additional gentle reminders here
        }
    }

    async handleMessage(message, sender, sendResponse) {
        console.log('Background received message:', message.type);
        
        switch (message.type) {
            case 'getFocusMode':
                sendResponse({ focusMode: this.focusMode, allowedTabIds: this.allowedTabIds });
                break;
                
            case 'setFocusMode':
                console.log('Setting focus mode:', message.enabled, 'with tabs:', message.allowedTabIds);
                await this.setFocusMode(message.enabled, message.allowedTabIds);
                sendResponse({ success: true });
                break;
                
            case 'getTabStats':
                const stats = await this.getTabStats();
                sendResponse(stats);
                break;
                
            case 'closeDuplicateTabs':
                const result = await this.closeDuplicateTabs();
                sendResponse(result);
                break;
                
            case 'trackActivity':
                await this.trackTabAccess(sender.tab.id);
                sendResponse({ success: true });
                break;
                
            case 'trackTimeSpent':
                // Handle time tracking
                sendResponse({ success: true });
                break;
                
            default:
                sendResponse({ error: 'Unknown message type' });
        }
    }

    async handleStorageChanged(changes, namespace) {
        if (namespace === 'local') {
            if (changes.focusMode) {
                this.focusMode = changes.focusMode.newValue;
                console.log('Focus mode changed to:', this.focusMode);
            }
            if (changes.allowedTabIds) {
                this.allowedTabIds = changes.allowedTabIds.newValue || [];
                console.log('Allowed tabs changed to:', this.allowedTabIds);
            }
        }
    }

    async handleAlarm(alarm) {
        if (alarm.name === 'cleanup') {
            await this.performPeriodicCleanup();
        }
    }

    async enforceFocusMode(tabId) {
        try {
            console.log('Enforcing focus mode - starting persistent reminders for tab:', tabId);
            
            // First, try to switch back to an allowed tab (attempt automatic switching)
            if (this.allowedTabIds.length > 0) {
                const tabs = await chrome.tabs.query({});
                const allowedTabs = tabs.filter(tab => this.allowedTabIds.includes(tab.id));
                
                if (allowedTabs.length > 0) {
                    console.log('Found allowed tabs:', allowedTabs.map(t => t.id));
                    
                    // Try to switch to the first available allowed tab
                    try {
                        console.log('Attempting to switch to tab:', allowedTabs[0].id);
                        
                        // Get the window of the allowed tab and focus it first
                        const allowedTab = allowedTabs[0];
                        await chrome.windows.update(allowedTab.windowId, { focused: true });
                        
                        // Then switch to the tab
                        await chrome.tabs.update(allowedTab.id, { active: true });
                        
                        console.log('Successfully switched to allowed tab:', allowedTab.id);
                        
                        // Show success notification
                        chrome.notifications.create('focus-redirect-success', {
                            type: 'basic',
                            iconUrl: 'icons/icon48.png',
                            title: 'Redirected to Focus Zone! 🎯',
                            message: 'You\'ve been guided back to your focus tabs.',
                            priority: 1
                        });
                        
                        // Send welcome back message to the allowed tab
                        this.sendWelcomeBackMessage(allowedTab.id);
                        
                        return; // Successfully redirected
                        
                    } catch (error) {
                        console.error('Failed to switch to allowed tab:', error);
                        // Fall through to show persistent reminder
                    }
                }
            }
            
            // If tab switching failed, show persistent reminder on current tab
            console.log('Tab switching failed or no allowed tabs found, showing persistent reminder');
            this.showPersistentReminder(tabId);
            
        } catch (error) {
            console.error('Error enforcing focus mode:', error);
            // Show persistent reminder as fallback
            this.showPersistentReminder(tabId);
        }
    }

    async showPersistentReminder(tabId) {
        try {
            console.log('Showing persistent reminder on tab:', tabId);
            
            // Show browser notification
            chrome.notifications.create('focus-reminder-persistent', {
                type: 'basic',
                iconUrl: 'icons/icon48.png',
                title: 'Focus Mode Active! 🧘',
                message: 'You\'re outside your focus zone. Persistent reminders will start shortly.',
                priority: 2
            });
            
            // Send persistent reminder message to content script
            chrome.tabs.sendMessage(tabId, {
                type: 'showPersistentFocusReminder',
                allowedTabCount: this.allowedTabIds.length
            }).catch(() => {
                console.log('Could not send persistent reminder to content script on tab:', tabId);
            });
            
        } catch (error) {
            console.error('Error showing persistent reminder:', error);
        }
    }

    async sendWelcomeBackMessage(tabId) {
        try {
            console.log('Sending welcome back message to tab:', tabId);
            
            // Send message to show gentle reminder on the allowed tab
            setTimeout(() => {
                chrome.tabs.sendMessage(tabId, {
                    type: 'showFocusReminder',
                    message: 'Welcome back to your focus zone! 🎯'
                }).catch(() => {
                    console.log('Could not send welcome back message to content script');
                });
            }, 500);
            
        } catch (error) {
            console.error('Error sending welcome back message:', error);
        }
    }

    async setFocusMode(enabled, allowedTabIds = []) {
        console.log('Setting focus mode:', enabled, 'with tabs:', allowedTabIds);
        
        this.focusMode = enabled;
        this.allowedTabIds = allowedTabIds;
        
        await chrome.storage.local.set({
            focusMode: enabled,
            allowedTabIds: allowedTabIds
        });

        if (enabled) {
            console.log('Focus mode enabled - NO TABS WILL BE CLOSED');
            
            // Show friendly notification instead of closing tabs
            chrome.notifications.create('focus-mode-enabled', {
                type: 'basic',
                iconUrl: 'icons/icon48.png',
                title: 'Focus Mode Activated! 🎯',
                message: `You can now focus on ${allowedTabIds.length} selected tab${allowedTabIds.length !== 1 ? 's' : ''}. Persistent reminders will guide you back if you stray.`,
                priority: 2
            });

            // Send message to content scripts to show focus indicators
            try {
                const tabs = await chrome.tabs.query({});
                for (const tab of tabs) {
                    if (allowedTabIds.includes(tab.id)) {
                        chrome.tabs.sendMessage(tab.id, {
                            type: 'focusModeEnabled',
                            allowedTabIds: allowedTabIds
                        }).catch(() => {
                            // Ignore errors for tabs that can't receive messages
                        });
                    }
                }
            } catch (error) {
                console.log('Could not send messages to content scripts:', error);
            }

            // IMPORTANT: NO TAB CLOSING HAPPENS HERE!
            console.log('Focus mode setup complete - all tabs preserved');
            
        } else {
            console.log('Focus mode disabled');
            
            // Notify that focus mode is disabled
            chrome.notifications.create('focus-mode-disabled', {
                type: 'basic',
                iconUrl: 'icons/icon48.png',
                title: 'Focus Mode Disabled',
                message: 'You can now browse all tabs freely. Persistent reminders stopped.',
                priority: 1
            });

            // Send message to content scripts to remove focus indicators and stop reminders
            try {
                const tabs = await chrome.tabs.query({});
                for (const tab of tabs) {
                    chrome.tabs.sendMessage(tab.id, {
                        type: 'focusModeDisabled'
                    }).catch(() => {
                        // Ignore errors for tabs that can't receive messages
                    });
                }
            } catch (error) {
                console.log('Could not send messages to content scripts:', error);
            }
        }
    }

    async showFocusModeWarning() {
        try {
            chrome.notifications.create('focus-warning', {
                type: 'basic',
                iconUrl: 'icons/icon48.png',
                title: 'Focus Mode Gentle Reminder',
                message: 'Focus mode is active. Persistent reminders will help guide you back!',
                priority: 2
            });

            // Auto-clear notification after 3 seconds
            setTimeout(() => {
                chrome.notifications.clear('focus-warning');
            }, 3000);
        } catch (error) {
            console.error('Error showing focus warning:', error);
        }
    }

    async getTabStats() {
        try {
            const tabs = await chrome.tabs.query({});
            const duplicates = this.findDuplicateTabs(tabs);
            
            return {
                totalTabs: tabs.length,
                activeTabs: tabs.filter(tab => tab.active).length,
                duplicateTabs: duplicates.length,
                windowCount: new Set(tabs.map(tab => tab.windowId)).size,
                focusMode: this.focusMode,
                focusTabCount: this.allowedTabIds.length
            };
        } catch (error) {
            console.error('Error getting tab stats:', error);
            return { 
                totalTabs: 0, 
                activeTabs: 0, 
                duplicateTabs: 0, 
                windowCount: 0,
                focusMode: false,
                focusTabCount: 0
            };
        }
    }

    findDuplicateTabs(tabs) {
        const urlMap = new Map();
        const duplicates = [];

        tabs.forEach(tab => {
            try {
                const url = new URL(tab.url).origin + new URL(tab.url).pathname;
                if (urlMap.has(url)) {
                    duplicates.push(tab);
                    if (!duplicates.includes(urlMap.get(url))) {
                        duplicates.push(urlMap.get(url));
                    }
                } else {
                    urlMap.set(url, tab);
                }
            } catch (error) {
                // Invalid URL, skip
            }
        });

        return duplicates;
    }

    async closeDuplicateTabs() {
        try {
            const tabs = await chrome.tabs.query({});
            const urlMap = new Map();
            const tabsToClose = [];

            tabs.forEach(tab => {
                try {
                    const url = new URL(tab.url).origin + new URL(tab.url).pathname;
                    if (urlMap.has(url)) {
                        // Keep the first occurrence, close duplicates
                        // But don't close if it's an allowed focus tab
                        if (!this.allowedTabIds.includes(tab.id)) {
                            tabsToClose.push(tab.id);
                        }
                    } else {
                        urlMap.set(url, tab);
                    }
                } catch (error) {
                    // Invalid URL, skip
                }
            });

            if (tabsToClose.length > 0) {
                await chrome.tabs.remove(tabsToClose);
                
                chrome.notifications.create('duplicates-closed', {
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: 'Focus Assistant',
                    message: `Closed ${tabsToClose.length} duplicate tabs (focus tabs preserved)`
                });

                return { success: true, closedCount: tabsToClose.length };
            }

            return { success: true, closedCount: 0 };
        } catch (error) {
            console.error('Error closing duplicate tabs:', error);
            return { success: false, error: error.message };
        }
    }

    async performPeriodicCleanup() {
        try {
            // Check for tabs that haven't been accessed in a while
            const tabs = await chrome.tabs.query({});
            const now = Date.now();
            const inactiveThreshold = 2 * 60 * 60 * 1000; // 2 hours
            
            // Get tab access times from storage
            const result = await chrome.storage.local.get('tabAccessTimes');
            const tabAccessTimes = result.tabAccessTimes || {};
            
            const inactiveTabs = tabs.filter(tab => {
                const lastAccess = tabAccessTimes[tab.id] || 0;
                return !tab.active && 
                       (now - lastAccess > inactiveThreshold) &&
                       !this.allowedTabIds.includes(tab.id); // Don't suggest closing focus tabs
            });

            if (inactiveTabs.length > 0) {
                // Notify user about inactive tabs (but don't close them)
                chrome.notifications.create('inactive-tabs', {
                    type: 'basic',
                    iconUrl: 'icons/icon48.png',
                    title: 'Focus Assistant',
                    message: `Found ${inactiveTabs.length} inactive tabs. Click to manage them (focus tabs preserved).`,
                    priority: 1
                });
            }
        } catch (error) {
            console.error('Error during periodic cleanup:', error);
        }
    }

    async trackTabAccess(tabId) {
        try {
            const result = await chrome.storage.local.get('tabAccessTimes');
            const tabAccessTimes = result.tabAccessTimes || {};
            
            tabAccessTimes[tabId] = Date.now();
            
            await chrome.storage.local.set({ tabAccessTimes });
            
            console.log('Tracked access for tab:', tabId);
        } catch (error) {
            console.error('Error tracking tab access:', error);
        }
    }
}

// Initialize the background service
const focusAssistant = new FocusAssistantBackground();

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        // Show welcome notification
        chrome.notifications.create('welcome', {
            type: 'basic',
            iconUrl: 'icons/icon48.png',
            title: 'Focus Assistant Installed!',
            message: 'Click the extension icon to start managing your tabs and staying focused with persistent reminders.'
        });
        
        // Set default settings
        chrome.storage.local.set({
            focusMode: false,
            allowedTabIds: [],
            tabAccessTimes: {}
        });
    }
});