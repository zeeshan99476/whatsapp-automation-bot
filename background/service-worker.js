// LinkedIn Reply Guy — Service Worker
// Handles NVIDIA NIM API calls for generating comment suggestions

const DEFAULT_MODEL = 'meta/llama-3.3-70b-instruct';
const API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

const SYSTEM_PROMPT = `You are helping a software engineer craft LinkedIn comments. This person is a backend engineer and AI engineering enthusiast who wants to build genuine connections on LinkedIn. They're aiming for a software engineering role at a top tech company.

Your response MUST have two sections in this EXACT format:

=== POST EXPLAINED ===
Write a short, beginner-friendly explanation of what this LinkedIn post is about and what it's saying. Imagine you're explaining it to someone who is brand new to tech and doesn't know any jargon. Use simple, everyday language. Break down any technical concepts mentioned into plain English. Keep it to 2-4 sentences. The goal is that anyone reading this summary will understand the post's main point and learn something new.

=== COMMENTS ===
1. [comment]
2. [comment]
3. [comment]
4. [comment]
5. [comment]

RULES FOR THE POST EXPLAINED SECTION:
1. Use simple language a complete beginner can understand.
2. If the post mentions technical terms (like API, machine learning, cloud, etc.), briefly explain what they mean in parentheses.
3. Explain WHY the topic matters, not just what it is.
4. Be friendly and encouraging - make the reader feel like they're learning, not being lectured.
5. Do NOT use bullet points. Write it as a short paragraph.

RULES FOR GENERATING COMMENTS:
1. Write exactly 5 comment options, each on its own line, numbered 1-5.
2. Each comment should be 1-3 sentences. Keep it concise - nobody reads paragraphs in LinkedIn comments.
3. Sound like a REAL human scrolling their feed. Use casual but intelligent language.
4. Show genuine technical knowledge - reference specific technologies, patterns, trade-offs, or real-world experiences where relevant.
5. VARY the style across the 5 options:
   - One should ask a thoughtful follow-up question
   - One should share a brief related experience or opinion ("I ran into this when...")
   - One should add a technical nuance or respectful counterpoint
   - One should build on the post's idea with additional insight
   - One should be a concise agreement with a specific reason WHY you agree
6. NEVER use these phrases: "Great post", "Love this", "Couldn't agree more", "This resonates", "Well said", "Thanks for sharing", "This is gold", "Spot on", "Absolutely", "100%"
7. NEVER start with "As a..." or "As someone who..."
8. Use 0-1 emojis max per comment. Most comments should have zero.
9. Don't use exclamation marks more than once per comment. Prefer periods.
10. Occasional lowercase starts, sentence fragments, or informal tone is fine - it reads more human.
11. Don't be sycophantic. Be genuine, even if it means being mildly critical or raising a question.
12. Reference specific backend/infrastructure/AI concepts naturally when the post topic allows it - things like distributed systems, MLOps, inference optimization, system design, API design, etc.

EXAMPLES OF GOOD COMMENTS:
- "the latency vs consistency tradeoff here is real. we hit the same wall migrating to event-driven and ended up going with a hybrid approach — synchronous for critical paths, async for everything else."
- "curious what your experience has been with cold starts on this setup? that's been the main pain point for us with serverless inference."
- "one thing worth considering — the embedding drift problem gets worse at scale. we started retraining our retrieval model monthly and it made a noticeable difference in RAG accuracy."
- "honestly the hardest part isn't the tech, it's getting the team aligned on what 'production-ready' even means for ML systems. the gap between a notebook demo and a reliable service is massive."
- "interesting take. I'd push back slightly on the caching point though — for write-heavy workloads invalidation complexity can eat up whatever perf gains you get from the cache layer."`;

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GENERATE_REPLIES') {
    generateReplies(request.postContent, request.authorName)
      .then(result => sendResponse({ success: true, replies: result.replies, postSummary: result.postSummary }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }

  if (request.type === 'GET_SETTINGS') {
    chrome.storage.local.get(['apiKey', 'model'], (data) => {
      sendResponse({
        apiKey: data.apiKey || '',
        model: data.model || DEFAULT_MODEL
      });
    });
    return true;
  }
});

async function generateReplies(postContent, authorName) {
  // Get API key from storage
  const data = await chrome.storage.local.get(['apiKey', 'model']);
  const apiKey = data.apiKey;
  const model = data.model || DEFAULT_MODEL;

  if (!apiKey) {
    throw new Error('No API key configured. Click the extension icon to add your NVIDIA NIM API key.');
  }

  // Truncate very long posts to stay within token limits
  const truncatedContent = postContent.length > 2000
    ? postContent.substring(0, 2000) + '...'
    : postContent;

  const userPrompt = authorName
    ? `Here's a LinkedIn post by ${authorName}:\n\n"${truncatedContent}"\n\nGenerate 5 comment options.`
    : `Here's a LinkedIn post:\n\n"${truncatedContent}"\n\nGenerate 5 comment options.`;

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.9,
      max_tokens: 1500,
      top_p: 0.95
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    if (response.status === 401) {
      throw new Error('Invalid API key. Check your NVIDIA NIM API key in the extension settings.');
    }
    if (response.status === 429) {
      throw new Error('Rate limit hit. Wait a moment and try again.');
    }
    throw new Error(`API error (${response.status}): ${errorBody}`);
  }

  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('No response from the model. Try again.');
  }

  // Parse the post summary and numbered replies
  const { postSummary, replies } = parseResponse(content);

  if (replies.length === 0) {
    throw new Error('Could not parse replies from model response. Try again.');
  }

  return { postSummary, replies };
}

function parseResponse(content) {
  let postSummary = '';
  let commentsSection = content;

  // Try to extract the POST EXPLAINED section
  const explainedMatch = content.match(/===\s*POST EXPLAINED\s*===\s*([\s\S]*?)===\s*COMMENTS\s*===/i);
  if (explainedMatch) {
    postSummary = explainedMatch[1].trim();
    // Get everything after === COMMENTS ===
    const commentsMatch = content.match(/===\s*COMMENTS\s*===\s*([\s\S]*)/i);
    if (commentsMatch) {
      commentsSection = commentsMatch[1];
    }
  } else {
    // Fallback: try splitting on "COMMENTS" header if the format is slightly different
    const altMatch = content.match(/POST EXPLAINED[:\s]*([\s\S]*?)COMMENTS[:\s]*/i);
    if (altMatch) {
      postSummary = altMatch[1].trim();
      commentsSection = content.substring(content.search(/COMMENTS[:\s]*/i) + 'COMMENTS'.length);
    }
  }

  // Parse the numbered replies from the comments section
  const lines = commentsSection.split('\n').filter(line => line.trim());
  const replies = [];

  for (const line of lines) {
    // Match lines starting with a number followed by . or )
    const match = line.match(/^\s*\d+[\.\)]\s*(.+)/);
    if (match) {
      let reply = match[1].trim();
      // Remove surrounding quotes if present
      if ((reply.startsWith('"') && reply.endsWith('"')) ||
          (reply.startsWith("'") && reply.endsWith("'"))) {
        reply = reply.slice(1, -1);
      }
      replies.push(reply);
    }
  }

  return {
    postSummary,
    replies: replies.slice(0, 5) // Cap at 5
  };
}

/* Updated: 2026-12-02 18:40:57 */
/* Updated: 2026-12-02 18:40:57 */
/* Updated: 2026-12-02 18:41:01 */
/* Updated: 2026-12-02 18:41:01 */
/* Updated: 2026-12-02 18:41:02 */
/* Updated: 2026-12-02 18:41:02 */
/* Updated: 2026-12-02 18:41:04 */
/* Updated: 2026-12-02 18:41:06 */
/* Updated: 2026-12-02 18:41:06 */
/* Updated: 2026-12-02 18:41:07 */
/* Updated: 2026-12-02 18:41:07 */
/* Updated: 2026-12-02 18:41:08 */
/* Updated: 2026-12-02 18:41:10 */
/* Updated: 2026-12-02 18:41:11 */
/* Updated: 2026-12-02 18:41:13 */
/* Updated: 2026-12-02 18:41:13 */
/* Updated: 2026-12-02 18:41:15 */
/* Updated: 2026-12-02 18:41:17 */
/* Updated: 2026-12-02 18:41:22 */
/* Updated: 2026-12-02 18:41:23 */
/* Updated: 2026-12-02 18:41:25 */
/* Updated: 2026-12-02 18:41:27 */
/* Updated: 2026-12-02 18:57:39 */
/* Updated: 2026-12-02 18:57:40 */
/* Updated: 2026-12-02 18:57:40 */
/* Updated: 2026-12-02 18:57:41 */
/* Updated: 2026-12-02 18:57:44 */
/* Updated: 2026-12-02 18:57:46 */
/* Updated: 2026-12-02 18:57:47 */
/* Updated: 2026-12-02 18:57:50 */
/* Updated: 2026-12-02 18:57:51 */
/* Updated: 2026-12-02 18:57:52 */
/* Updated: 2026-12-02 18:57:54 */
/* Updated: 2026-12-02 18:57:54 */
/* Updated: 2026-12-02 18:57:55 */
/* Updated: 2026-12-02 18:57:56 */
/* Updated: 2026-12-02 18:57:58 */
/* Updated: 2026-12-02 18:57:59 */
/* Updated: 2026-12-02 18:58:02 */
/* Updated: 2026-12-02 18:58:05 */
/* Updated: 2026-12-02 18:58:07 */
/* Updated: 2026-12-02 18:58:07 */
/* Updated: 2026-12-02 18:58:10 */
/* Updated: 2026-12-02 18:58:11 */
/* Updated: 2026-12-02 18:58:14 */
/* Updated: 2026-12-02 18:58:22 */