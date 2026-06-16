// Application State
let updatesData = [];
let filteredUpdates = [];
let currentFilterCategory = 'all';
let currentSortOrder = 'newest';
let searchQuery = '';

// Active composing tweet state
let composingTweet = {
    originalText: '',
    category: '',
    date: '',
    linkUrl: '',
    customText: '',
    activeTags: ['BigQuery', 'GoogleCloud']
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const categoryFilter = document.getElementById('category-filter');
const sortOrder = document.getElementById('sort-order');
const feedContainer = document.getElementById('feed-container');
const loader = document.getElementById('loader');
const emptyState = document.getElementById('empty-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statIssues = document.getElementById('stat-issues');
const statDeprecations = document.getElementById('stat-deprecations');
const statCards = document.querySelectorAll('.stat-card');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const tweetLinkPreview = document.getElementById('tweet-link-preview');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const sendTweetBtn = document.getElementById('send-tweet-btn');
const charCounter = document.getElementById('char-counter');
const progressCircle = document.getElementById('progress-circle');
const hashtagChips = document.querySelectorAll('.hashtag-chip');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchUpdates(false);
    setupEventListeners();
});

// Setup Events
function setupEventListeners() {
    // Refresh feed
    refreshBtn.addEventListener('click', () => fetchUpdates(true));

    // Search and Filters
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        clearSearchBtn.style.display = searchQuery ? 'flex' : 'none';
        applyFiltersAndSort();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFiltersAndSort();
    });

    categoryFilter.addEventListener('change', (e) => {
        currentFilterCategory = e.target.value;
        syncStatCardActiveState();
        applyFiltersAndSort();
    });

    sortOrder.addEventListener('change', (e) => {
        currentSortOrder = e.target.value;
        applyFiltersAndSort();
    });

    // Stat Cards quick filters
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const filter = card.getAttribute('data-filter');
            currentFilterCategory = filter;
            categoryFilter.value = filter;
            syncStatCardActiveState();
            applyFiltersAndSort();
        });
    });

    // Reset Filters button (empty state)
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        categoryFilter.value = 'all';
        currentFilterCategory = 'all';
        syncStatCardActiveState();
        applyFiltersAndSort();
    });

    // Modal Close
    closeModalBtn.addEventListener('click', hideTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) hideTweetModal();
    });

    // Tweet Input Counter & Ring Update
    tweetTextarea.addEventListener('input', (e) => {
        composingTweet.customText = e.target.value;
        updateTweetCharacterCount();
    });

    // Hashtag Chips Toggle
    hashtagChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const tag = chip.getAttribute('data-tag');
            chip.classList.toggle('active');
            
            if (chip.classList.contains('active')) {
                if (!composingTweet.activeTags.includes(tag)) {
                    composingTweet.activeTags.push(tag);
                }
            } else {
                composingTweet.activeTags = composingTweet.activeTags.filter(t => t !== tag);
            }
            
            // Re-compose default message with updated tags if text wasn't manually edited, 
            // or just update character count since tags are appended in the final tweet structure.
            updateTweetCharacterCount();
        });
    });

    // Copy Tweet button inside modal
    copyTweetBtn.addEventListener('click', () => {
        const fullText = buildFullTweetText();
        navigator.clipboard.writeText(fullText)
            .then(() => showToast('success', 'Copied!', 'Tweet copied to clipboard.'))
            .catch(() => showToast('error', 'Error', 'Failed to copy to clipboard.'));
    });

    // Post to X button
    sendTweetBtn.addEventListener('click', () => {
        const fullText = buildFullTweetText();
        const tweetLength = calculateTweetLength(fullText);
        if (tweetLength > 280) {
            showToast('error', 'Limit Exceeded', 'Your post exceeds the 280-character limit.');
            return;
        }
        
        // Encode URL and text for Web Intent
        const encodedText = encodeURIComponent(fullText);
        // Note: We embed the URL directly inside the tweet text for intent layout consistency
        const xUrl = `https://x.com/intent/post?text=${encodedText}`;
        window.open(xUrl, '_blank', 'noopener,noreferrer');
        hideTweetModal();
        showToast('success', 'Opening X', 'Post composer opened in new window.');
    });
}

// Sync Active States of Stat Cards
function syncStatCardActiveState() {
    statCards.forEach(card => {
        const filter = card.getAttribute('data-filter');
        if (filter === currentFilterCategory) {
            card.classList.add('active-filter');
        } else {
            card.classList.remove('active-filter');
        }
    });
}

// Fetch Release Notes
function fetchUpdates(forceRefresh = false) {
    // Show spinner, disable button
    refreshIcon.classList.add('fa-spin-custom');
    refreshBtn.disabled = true;
    loader.style.display = 'flex';
    feedContainer.style.display = 'none';
    emptyState.style.display = 'none';

    let url = '/api/updates';
    if (forceRefresh) {
        url += '?refresh=true';
    }

    fetch(url)
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! Status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (data.error) {
                showToast('error', 'Fetch Error', data.error);
                if (data.warning) {
                    showToast('warning', 'Warning', data.warning);
                }
            }

            updatesData = data.updates || [];
            
            // Update stats indicators
            updateStatsUI(updatesData);
            
            // Refresh feed display
            applyFiltersAndSort();
            
            if (forceRefresh) {
                showToast('success', 'Feed Refreshed', `Successfully fetched ${updatesData.length} updates.`);
            }
        })
        .catch(err => {
            console.error(err);
            showToast('error', 'Network Error', 'Failed to retrieve BigQuery release notes. Check backend.');
            loader.style.display = 'none';
            emptyState.style.display = 'flex';
        })
        .finally(() => {
            refreshIcon.classList.remove('fa-spin-custom');
            refreshBtn.disabled = false;
        });
}

// Calculate Stats and Display them
function updateStatsUI(updates) {
    statTotal.textContent = updates.length;
    
    const featuresCount = updates.filter(u => u.category === 'Feature').length;
    const issuesCount = updates.filter(u => u.category === 'Issue').length;
    const deprecationsCount = updates.filter(u => u.category === 'Deprecation').length;
    
    statFeatures.textContent = featuresCount;
    statIssues.textContent = issuesCount;
    statDeprecations.textContent = deprecationsCount;
}

// Filter, Search, and Sort Logic
function applyFiltersAndSort() {
    // 1. Filter
    filteredUpdates = updatesData.filter(update => {
        // Category Filter
        if (currentFilterCategory !== 'all' && update.category !== currentFilterCategory) {
            return false;
        }
        
        // Search Filter
        if (searchQuery) {
            const contentMatch = update.text.toLowerCase().includes(searchQuery);
            const categoryMatch = update.category.toLowerCase().includes(searchQuery);
            const dateMatch = update.date.toLowerCase().includes(searchQuery);
            return contentMatch || categoryMatch || dateMatch;
        }
        
        return true;
    });

    // 2. Sort
    filteredUpdates.sort((a, b) => {
        // Fallback sorting by ISO date strings
        const dateA = new Date(a.updated || a.date);
        const dateB = new Date(b.updated || b.date);
        
        if (currentSortOrder === 'newest') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });

    // 3. Render
    renderFeed();
}

// Render Feed to UI
function renderFeed() {
    loader.style.display = 'none';
    
    if (filteredUpdates.length === 0) {
        feedContainer.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }
    
    emptyState.style.display = 'none';
    feedContainer.style.display = 'grid';
    feedContainer.innerHTML = '';
    
    filteredUpdates.forEach(update => {
        const card = document.createElement('div');
        const catClass = `card-${update.category.toLowerCase()}`;
        const badgeClass = `badge-${update.category.toLowerCase()}`;
        
        // Category Icon Selection
        let catIcon = 'fa-cloud';
        if (update.category === 'Feature') catIcon = 'fa-wand-magic-sparkles';
        else if (update.category === 'Issue') catIcon = 'fa-triangle-exclamation';
        else if (update.category === 'Deprecation') catIcon = 'fa-ban';
        
        card.className = `update-card ${catClass}`;
        card.innerHTML = `
            <div class="card-meta">
                <div class="card-badge-date">
                    <span class="badge ${badgeClass}">
                        <i class="fa-solid ${catIcon}" style="margin-right: 0.4rem;"></i>
                        ${update.category}
                    </span>
                    <span class="card-date">${update.date}</span>
                </div>
                <div class="card-actions">
                    <button class="btn-icon btn-icon-copy" title="Copy text & link">
                        <i class="fa-regular fa-copy"></i>
                    </button>
                    <button class="btn-icon btn-icon-tweet" title="Share on X (Twitter)">
                        <i class="fa-brands fa-x-twitter"></i>
                    </button>
                </div>
            </div>
            <div class="card-content">
                ${update.html}
            </div>
        `;
        
        // Event Listeners for action buttons inside card
        const copyBtn = card.querySelector('.btn-icon-copy');
        copyBtn.addEventListener('click', () => {
            const copyText = `Google Cloud BigQuery Update (${update.date}) - [${update.category}]\n\n${update.text}\n\nRead more: ${update.link}`;
            navigator.clipboard.writeText(copyText)
                .then(() => showToast('success', 'Copied', 'Update details copied to clipboard!'))
                .catch(() => showToast('error', 'Copy Failed', 'Unable to copy to clipboard.'));
        });
        
        const tweetBtn = card.querySelector('.btn-icon-tweet');
        tweetBtn.addEventListener('click', () => {
            openTweetModal(update);
        });

        feedContainer.appendChild(card);
    });
}

// Tweet Modal Operations
function openTweetModal(update) {
    composingTweet.originalText = update.text;
    composingTweet.category = update.category;
    composingTweet.date = update.date;
    composingTweet.linkUrl = update.link;
    
    // Set custom compose text based on original text (truncated neatly)
    const categoryEmoji = update.category === 'Feature' ? '🚀' : update.category === 'Issue' ? '⚠️' : update.category === 'Deprecation' ? '🚫' : '📢';
    const introText = `${categoryEmoji} BigQuery Release: [${update.category}] (${update.date})\n`;
    
    // Calculate space for link and tags
    // Let's estimate remaining space:
    // Max is 280
    // URL takes exactly 23 chars
    // Hashtags dynamically calculated.
    const tagsText = getHashtagsString();
    const linkAndTagsLen = 23 + tagsText.length + 3; // URL (23) + newline + tags + spaces
    const maxDescLength = 280 - introText.length - linkAndTagsLen - 10; // safety margin
    
    let descriptionText = update.text;
    if (descriptionText.length > maxDescLength) {
        descriptionText = descriptionText.substring(0, maxDescLength - 3) + '...';
    }
    
    composingTweet.customText = `${introText}${descriptionText}`;
    tweetTextarea.value = composingTweet.customText;
    
    // Show Link Preview URL in composer
    tweetLinkPreview.href = update.link;
    tweetLinkPreview.textContent = update.link;
    
    // Reset hashtags chips in UI to match active state
    hashtagChips.forEach(chip => {
        const tag = chip.getAttribute('data-tag');
        if (composingTweet.activeTags.includes(tag)) {
            chip.classList.add('active');
        } else {
            chip.classList.remove('active');
        }
    });

    updateTweetCharacterCount();
    
    // Show Modal
    tweetModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // prevent scroll behind modal
}

function hideTweetModal() {
    tweetModal.style.display = 'none';
    document.body.style.overflow = '';
}

// Helper to gather active hashtags as a string
function getHashtagsString() {
    if (composingTweet.activeTags.length === 0) return '';
    return '\n' + composingTweet.activeTags.map(tag => `#${tag}`).join(' ');
}

// Build the complete final text including URL and hashtags
function buildFullTweetText() {
    const text = composingTweet.customText.trim();
    const tags = getHashtagsString();
    const link = composingTweet.linkUrl ? `\n\n${composingTweet.linkUrl}` : '';
    return `${text}${link}${tags}`;
}

// Calculate tweet length including Twitter's specific 23-char URL shortening rules
function calculateTweetLength(text) {
    if (!text) return 0;
    
    let length = text.length;
    
    // Find URLs in text and account for 23-char shortening
    // Regex matches http:// or https:// followed by non-whitespace
    const urlRegex = /https?:\/\/[^\s]+/g;
    const matches = text.match(urlRegex);
    
    if (matches) {
        matches.forEach(match => {
            // Subtract original URL length and add 23 characters
            length = length - match.length + 23;
        });
    }
    
    return length;
}

// Update modal character counter and progress circle
function updateTweetCharacterCount() {
    const fullText = buildFullTweetText();
    const tweetLength = calculateTweetLength(fullText);
    
    charCounter.textContent = tweetLength;
    
    // Update counter color & button states
    const charBox = document.querySelector('.character-count-box');
    if (tweetLength > 280) {
        charBox.classList.add('exceeded');
        sendTweetBtn.disabled = true;
        sendTweetBtn.style.opacity = '0.5';
    } else {
        charBox.classList.remove('exceeded');
        sendTweetBtn.disabled = false;
        sendTweetBtn.style.opacity = '1';
    }
    
    // Progress Circle Animation
    const percent = Math.min((tweetLength / 280) * 100, 100);
    const radius = parseFloat(progressCircle.getAttribute('r'));
    const circumference = 2 * Math.PI * radius; // 62.8
    const offset = circumference - (percent / 100) * circumference;
    
    progressCircle.style.strokeDashoffset = offset;
    
    // Color circle yellow when close to limit (250+), red when exceeded
    if (tweetLength >= 280) {
        progressCircle.style.stroke = 'var(--color-issue)';
    } else if (tweetLength >= 250) {
        progressCircle.style.stroke = 'var(--color-deprecation)';
    } else {
        progressCircle.style.stroke = 'var(--color-twitter)';
    }
}

// Toast Notifications Helper
function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Select Icon based on toast type
    let iconClass = 'fa-circle-info';
    if (type === 'success') iconClass = 'fa-circle-check';
    else if (type === 'warning') iconClass = 'fa-triangle-exclamation';
    else if (type === 'error') iconClass = 'fa-circle-xmark';
    
    toast.innerHTML = `
        <div class="toast-icon">
            <i class="fa-solid ${iconClass}"></i>
        </div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;
    
    container.appendChild(toast);
    
    // Animate Show
    setTimeout(() => {
        toast.classList.add('show');
    }, 50);
    
    // Auto dismiss after 4 seconds
    const autoDismiss = setTimeout(() => {
        dismissToast(toast);
    }, 4000);
    
    // Close button click
    toast.querySelector('.toast-close').addEventListener('click', () => {
        clearTimeout(autoDismiss);
        dismissToast(toast);
    });
}

function dismissToast(toast) {
    toast.classList.remove('show');
    // Wait for transition to complete before removing from DOM
    setTimeout(() => {
        toast.remove();
    }, 300);
}
