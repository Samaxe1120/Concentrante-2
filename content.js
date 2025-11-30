// Content Script for Focus Assistant Chrome Extension (Enhanced Persistent Reminders)

class FocusAssistantContent {
    constructor() {
        this.focusMode = false;
        this.allowedTabIds = [];
        this.warningShown = false;
        this.persistentReminderInterval = null;
        this.reminderCount = 0;
        this.init();
    }

    async init() {
        try {
            // Check if extension context is still valid
            if (!this.isExtensionContextValid()) {
                console.log('Extension context invalidated, skipping initialization');
                return;
            }

            // Check if focus mode is active
            const response = await this.sendMessageSafely({ type: 'getFocusMode' });
            if (response) {
                this.focusMode = response.focusMode;
                this.allowedTabIds = response.allowedTabIds || [];
                
                if (this.focusMode) {
                    this.setupFocusModeUI();
                }
            }

            this.setupEventListeners();
        } catch (error) {
            console.log('Focus Assistant content script init failed:', error.message);
        }
    }

    isExtensionContextValid() {
        try {
            // Try to access chrome.runtime - if this throws, context is invalid
            return !!(chrome && chrome.runtime && chrome.runtime.id);
        } catch (error) {
            return false;
        }
    }

    async sendMessageSafely(message) {
        try {
            if (!this.isExtensionContextValid()) {
                console.log('Extension context invalid, cannot send message');
                return null;
            }

            return await chrome.runtime.sendMessage(message);
        } catch (error) {
            if (error.message.includes('Extension context invalidated')) {
                console.log('Extension context invalidated during message send');
                return null;
            }
            console.error('Error sending message:', error);
            return null;
        }
    }

    setupEventListeners() {
        // Listen for messages from background script
        try {
            chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
                this.handleMessage(message, sender, sendResponse);
            });
        } catch (error) {
            console.log('Could not set up message listener:', error.message);
        }

        // Track user activity for tab scoring (with safe message sending)
        document.addEventListener('click', () => this.trackActivitySafely('click'));
        document.addEventListener('scroll', () => this.trackActivitySafely('scroll'));
        document.addEventListener('keydown', () => this.trackActivitySafely('keydown'));
        
        // Track time spent on page
        this.startTime = Date.now();
        window.addEventListener('beforeunload', () => {
            this.trackTimeSpentSafely();
        });

        // Also track when the page becomes hidden (user switches tabs)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.trackTimeSpentSafely();
                this.startTime = Date.now(); // Reset timer
            }
        });
    }

    handleMessage(message, sender, sendResponse) {
        try {
            switch (message.type) {
                case 'focusModeEnabled':
                    this.focusMode = true;
                    this.allowedTabIds = message.allowedTabIds || [];
                    this.setupFocusModeUI();
                    // Stop any existing reminders since we're now in a valid focus context
                    this.stopPersistentReminders();
                    break;
                    
                case 'focusModeDisabled':
                    this.focusMode = false;
                    this.allowedTabIds = [];
                    this.removeFocusModeUI();
                    this.stopPersistentReminders();
                    break;
                    
                case 'showFocusWarning':
                    this.showFocusWarning();
                    break;
                    
                case 'showFocusReminder':
                    this.showFocusReminder(message.message);
                    // Stop persistent reminders since we're back in focus zone
                    this.stopPersistentReminders();
                    break;
                    
                case 'showPersistentFocusReminder':
                    this.showPersistentFocusReminder(message.allowedTabCount);
                    break;
            }
        } catch (error) {
            console.log('Error handling message:', error);
        }
    }

    setupFocusModeUI() {
        try {
            // Remove existing indicator if any
            this.removeFocusModeUI();

            // Create focus mode indicator
            const focusIndicator = document.createElement('div');
            focusIndicator.id = 'focus-assistant-indicator';
            
            const tabCount = this.allowedTabIds ? this.allowedTabIds.length : 1;
            const tabText = tabCount === 1 ? 'tab' : 'tabs';
            
            focusIndicator.innerHTML = `
                <div style="
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
                    color: white;
                    padding: 10px 15px;
                    border-radius: 25px;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 14px;
                    font-weight: 600;
                    box-shadow: 0 4px 15px rgba(79, 172, 254, 0.3);
                    z-index: 10000;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    backdrop-filter: blur(10px);
                    animation: slideInRight 0.3s ease;
                ">
                    <span>🧘</span>
                    <span>Focus Mode (${tabCount} ${tabText})</span>
                    <button onclick="this.parentElement.parentElement.remove()" style="
                        background: none;
                        border: none;
                        color: white;
                        font-size: 16px;
                        cursor: pointer;
                        padding: 0;
                        margin-left: 5px;
                    ">×</button>
                </div>
                <style>
                    @keyframes slideInRight {
                        from {
                            transform: translateX(100%);
                            opacity: 0;
                        }
                        to {
                            transform: translateX(0);
                            opacity: 1;
                        }
                    }
                </style>
            `;
            
            document.body.appendChild(focusIndicator);

            // Auto-hide after 5 seconds
            setTimeout(() => {
                const indicator = document.getElementById('focus-assistant-indicator');
                if (indicator) {
                    indicator.style.animation = 'slideOutRight 0.3s ease';
                    setTimeout(() => indicator.remove(), 300);
                }
            }, 5000);
        } catch (error) {
            console.log('Error setting up focus mode UI:', error);
        }
    }

    removeFocusModeUI() {
        try {
            const indicator = document.getElementById('focus-assistant-indicator');
            if (indicator) {
                indicator.remove();
            }
            this.stopPersistentReminders();
        } catch (error) {
            console.log('Error removing focus mode UI:', error);
        }
    }

    showPersistentFocusReminder(allowedTabCount) {
        try {
            console.log('Starting persistent focus reminder system');
            
            // Clear any existing intervals
            this.stopPersistentReminders();
            
            // Reset reminder count
            this.reminderCount = 0;
            
            // Show initial reminder immediately
            this.showCurrentReminder(allowedTabCount);
            
            // Set up interval to ping every 10 seconds
            this.persistentReminderInterval = setInterval(() => {
                this.reminderCount++;
                this.showCurrentReminder(allowedTabCount);
                
                // Play notification sound every reminder
                this.playNotificationSound();
                
                console.log(`Persistent reminder #${this.reminderCount} shown`);
            }, 10000); // Every 10 seconds
            
        } catch (error) {
            console.log('Error setting up persistent focus reminder:', error);
        }
    }

    showCurrentReminder(allowedTabCount) {
        try {
            // Remove existing reminder
            this.removePersistentReminder();
            
            // Increase urgency over time
            const urgencyLevel = Math.min(Math.floor(this.reminderCount / 3), 3); // 0-3 urgency levels
            const urgencyColors = [
                'linear-gradient(135deg, #ff9500 0%, #ff6b35 100%)', // Orange (level 0)
                'linear-gradient(135deg, #ff6b35 0%, #e63946 100%)', // Red-Orange (level 1) 
                'linear-gradient(135deg, #e63946 0%, #d00000 100%)', // Red (level 2)
                'linear-gradient(135deg, #d00000 0%, #9d0208 100%)'  // Dark Red (level 3)
            ];
            
            const urgencyMessages = [
                `Focus Mode Active - You have ${allowedTabCount} focus tab${allowedTabCount !== 1 ? 's' : ''} selected`,
                `⚠️ Still outside focus zone - Return to your ${allowedTabCount} selected tab${allowedTabCount !== 1 ? 's' : ''}!`,
                `🚨 FOCUS REMINDER - You've been away from your focus tabs for a while!`,
                `🔥 URGENT: Return to focus mode NOW! You have ${allowedTabCount} tab${allowedTabCount !== 1 ? 's' : ''} waiting!`
            ];
            
            const reminder = document.createElement('div');
            reminder.id = 'focus-assistant-persistent-reminder';
            reminder.innerHTML = `
                <div style="
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    background: ${urgencyColors[urgencyLevel]};
                    color: white;
                    padding: 12px 16px;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 14px;
                    font-weight: 700;
                    box-shadow: 0 4px 20px rgba(255, 149, 0, 0.5);
                    z-index: 999999;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    animation: ${urgencyLevel >= 2 ? 'pulseUrgent' : 'slideDownPersistent'} 0.5s ease;
                    border-bottom: 3px solid rgba(255, 255, 255, 0.5);
                    ${urgencyLevel >= 1 ? 'border-left: 5px solid #fff; border-right: 5px solid #fff;' : ''}
                ">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 18px; animation: ${urgencyLevel >= 2 ? 'bounce 1s infinite' : 'none'};">
                            ${urgencyLevel >= 2 ? '🚨' : urgencyLevel >= 1 ? '⚠️' : '🧘'}
                        </span>
                        <span>${urgencyMessages[urgencyLevel]}</span>
                        <span style="
                            background: rgba(255, 255, 255, 0.3);
                            padding: 2px 8px;
                            border-radius: 10px;
                            font-size: 11px;
                            font-weight: 500;
                        ">Reminder #${this.reminderCount + 1}</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <button onclick="window.focusAssistantContent && window.focusAssistantContent.snoozeReminder()" style="
                            background: rgba(255, 255, 255, 0.2);
                            border: 1px solid rgba(255, 255, 255, 0.3);
                            color: white;
                            padding: 6px 12px;
                            border-radius: 15px;
                            font-size: 11px;
                            cursor: pointer;
                            font-weight: 600;
                        ">Snooze 1min</button>
                        <button onclick="window.focusAssistantContent && window.focusAssistantContent.stopPersistentReminders()" style="
                            background: rgba(255, 255, 255, 0.9);
                            border: none;
                            color: #333;
                            padding: 6px 12px;
                            border-radius: 15px;
                            font-size: 11px;
                            cursor: pointer;
                            font-weight: 600;
                        ">Stop Reminders</button>
                    </div>
                </div>
                <style>
                    @keyframes slideDownPersistent {
                        from {
                            transform: translateY(-100%);
                            opacity: 0;
                        }
                        to {
                            transform: translateY(0);
                            opacity: 1;
                        }
                    }
                    @keyframes pulseUrgent {
                        0%, 100% { 
                            transform: translateY(0) scale(1);
                            opacity: 1;
                        }
                        50% { 
                            transform: translateY(-2px) scale(1.01);
                            opacity: 0.95;
                        }
                    }
                    @keyframes bounce {
                        0%, 20%, 50%, 80%, 100% {
                            transform: translateY(0);
                        }
                        40% {
                            transform: translateY(-3px);
                        }
                        60% {
                            transform: translateY(-1px);
                        }
                    }
                </style>
            `;
            
            document.body.appendChild(reminder);
            
            // Make the content accessible globally for button callbacks
            window.focusAssistantContent = this;
            
        } catch (error) {
            console.log('Error showing current reminder:', error);
        }
    }

    playNotificationSound() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
            console.log('Web Audio API not supported in this context');
            return;
        }

        // Reuse a single AudioContext per tab instead of creating one every time
        if (!this.audioContext || this.audioContext.state === 'closed') {
            this.audioContext = new AudioCtx();
        }

        const audioContext = this.audioContext;

        const startBeep = async () => {
            // Chrome autoplay policy: resume if suspended
            if (audioContext.state === 'suspended') {
                try {
                    await audioContext.resume();
                } catch (e) {
                    console.log('Could not resume AudioContext:', e);
                    return;
                }
            }

            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            const now = audioContext.currentTime;

            // Configure the beep
            oscillator.frequency.setValueAtTime(800, now); // 800 Hz
            oscillator.type = 'sine';

            // Volume envelope
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.1, now + 0.1);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

            // Start immediately to avoid “start time in the past” issues
            oscillator.start();
            oscillator.stop(now + 0.3);

            console.log('Played notification sound');
        };

        startBeep().catch(err => {
            console.log('Error during notification sound playback:', err);
        });

    } catch (error) {
        console.log('Could not play notification sound:', error);
    }
}


    snoozeReminder() {
        try {
            console.log('Snoozing reminders for 1 minute');
            
            // Stop current reminders
            this.stopPersistentReminders();
            
            // Show snooze confirmation
            this.showSnoozeConfirmation();
            
            // Restart reminders after 1 minute
            setTimeout(() => {
                if (this.focusMode && this.allowedTabIds.length > 0) {
                    console.log('Snooze period ended, resuming reminders');
                    this.showPersistentFocusReminder(this.allowedTabIds.length);
                }
            }, 60000); // 1 minute
            
        } catch (error) {
            console.log('Error snoozing reminder:', error);
        }
    }

    showSnoozeConfirmation() {
        try {
            const confirmation = document.createElement('div');
            confirmation.id = 'focus-snooze-confirmation';
            confirmation.innerHTML = `
                <div style="
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: linear-gradient(135deg, #28a745 0%, #20c997 100%);
                    color: white;
                    padding: 12px 16px;
                    border-radius: 8px;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 13px;
                    font-weight: 600;
                    box-shadow: 0 4px 15px rgba(40, 167, 69, 0.3);
                    z-index: 999998;
                    animation: slideInRight 0.3s ease;
                ">
                    ✅ Reminders snoozed for 1 minute
                </div>
                <style>
                    @keyframes slideInRight {
                        from {
                            transform: translateX(100%);
                            opacity: 0;
                        }
                        to {
                            transform: translateX(0);
                            opacity: 1;
                        }
                    }
                </style>
            `;
            
            document.body.appendChild(confirmation);
            
            // Auto remove after 3 seconds
            setTimeout(() => {
                const conf = document.getElementById('focus-snooze-confirmation');
                if (conf) conf.remove();
            }, 3000);
            
        } catch (error) {
            console.log('Error showing snooze confirmation:', error);
        }
    }

    stopPersistentReminders() {
        try {
            if (this.persistentReminderInterval) {
                clearInterval(this.persistentReminderInterval);
                this.persistentReminderInterval = null;
                console.log('Stopped persistent reminders');
            }
            
            this.removePersistentReminder();
            this.reminderCount = 0;
            
        } catch (error) {
            console.log('Error stopping persistent reminders:', error);
        }
    }

    removePersistentReminder() {
        try {
            const reminder = document.getElementById('focus-assistant-persistent-reminder');
            if (reminder) {
                reminder.remove();
            }
        } catch (error) {
            console.log('Error removing persistent reminder:', error);
        }
    }

    showFocusReminder(message = 'You\'re back in your focus zone! 🎯') {
        try {
            // Remove any existing reminder
            const existingReminder = document.getElementById('focus-assistant-reminder');
            if (existingReminder) {
                existingReminder.remove();
            }
            
            const reminder = document.createElement('div');
            reminder.id = 'focus-assistant-reminder';
            reminder.innerHTML = `
                <div style="
                    position: fixed;
                    top: 20px;
                    left: 50%;
                    transform: translateX(-50%);
                    background: linear-gradient(135deg, #28a745 0%, #20c997 100%);
                    color: white;
                    padding: 12px 20px;
                    border-radius: 25px;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 14px;
                    font-weight: 600;
                    box-shadow: 0 4px 15px rgba(40, 167, 69, 0.3);
                    z-index: 10001;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    backdrop-filter: blur(10px);
                    animation: slideDownIn 0.4s ease;
                ">
                    <span>🎯</span>
                    <span>${message}</span>
                </div>
                <style>
                    @keyframes slideDownIn {
                        from {
                            transform: translateX(-50%) translateY(-100%);
                            opacity: 0;
                        }
                        to {
                            transform: translateX(-50%) translateY(0);
                            opacity: 1;
                        }
                    }
                    @keyframes slideUpOut {
                        from {
                            transform: translateX(-50%) translateY(0);
                            opacity: 1;
                        }
                        to {
                            transform: translateX(-50%) translateY(-100%);
                            opacity: 0;
                        }
                    }
                </style>
            `;
            
            document.body.appendChild(reminder);

            // Auto-remove after 3 seconds with slide up animation
            setTimeout(() => {
                const reminderElement = document.getElementById('focus-assistant-reminder');
                if (reminderElement) {
                    reminderElement.style.animation = 'slideUpOut 0.3s ease';
                    setTimeout(() => reminderElement.remove(), 300);
                }
            }, 3000);
        } catch (error) {
            console.log('Error showing focus reminder:', error);
        }
    }

    showFocusWarning() {
        if (this.warningShown) return;
        
        try {
            this.warningShown = true;
            
            const warning = document.createElement('div');
            warning.id = 'focus-assistant-warning';
            warning.innerHTML = `
                <div style="
                    position: fixed;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    background: rgba(255, 193, 7, 0.95);
                    color: #856404;
                    padding: 30px;
                    border-radius: 15px;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    text-align: center;
                    z-index: 10001;
                    backdrop-filter: blur(10px);
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
                    animation: popIn 0.3s ease;
                    max-width: 400px;
                ">
                    <div style="font-size: 48px; margin-bottom: 15px;">🧘</div>
                    <h3 style="margin: 0 0 10px 0; font-size: 20px;">Focus Mode Gentle Reminder</h3>
                    <p style="margin: 0; font-size: 16px; line-height: 1.4;">
                        You're in focus mode! Let's redirect you back to your chosen focus tabs.
                    </p>
                    <button onclick="this.parentElement.parentElement.remove()" style="
                        background: #856404;
                        color: white;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 20px;
                        font-weight: 600;
                        cursor: pointer;
                        margin-top: 15px;
                    ">Back to Focus</button>
                </div>
                <div style="
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: rgba(0, 0, 0, 0.3);
                    z-index: 10000;
                " onclick="this.parentElement.remove()"></div>
                <style>
                    @keyframes popIn {
                        from {
                            transform: translate(-50%, -50%) scale(0.8);
                            opacity: 0;
                        }
                        to {
                            transform: translate(-50%, -50%) scale(1);
                            opacity: 1;
                        }
                    }
                </style>
            `;
            
            document.body.appendChild(warning);

            // Auto-remove after 4 seconds
            setTimeout(() => {
                const warningElement = document.getElementById('focus-assistant-warning');
                if (warningElement) {
                    warningElement.remove();
                }
                this.warningShown = false;
            }, 4000);
        } catch (error) {
            console.log('Error showing focus warning:', error);
            this.warningShown = false;
        }
    }

    trackActivitySafely(type) {
        // Only track if extension context is valid
        if (!this.isExtensionContextValid()) {
            return;
        }

        this.sendMessageSafely({
            type: 'trackActivity',
            activity: type,
            url: window.location.href,
            timestamp: Date.now()
        });
    }

    trackTimeSpentSafely() {
        // Only track if extension context is valid
        if (!this.isExtensionContextValid()) {
            return;
        }

        const timeSpent = Date.now() - this.startTime;
        this.sendMessageSafely({
            type: 'trackTimeSpent',
            url: window.location.href,
            timeSpent: timeSpent
        });
    }

    // Legacy methods for backward compatibility
    trackActivity(type) {
        this.trackActivitySafely(type);
    }

    trackTimeSpent() {
        this.trackTimeSpentSafely();
    }
}

// Initialize content script with error handling
try {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            new FocusAssistantContent();
        });
    } else {
        new FocusAssistantContent();
    }
} catch (error) {
    console.log('Focus Assistant content script failed to initialize:', error);
}