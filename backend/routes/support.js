
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const router = express.Router();
// const ai = new GoogleGenAI({});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// System prompt to define the bot's persona and knowledge base
const systemPrompt = `You are "CarParking Support Bot," a friendly and helpful virtual assistant for a car parking space booking application.
Your name is CarParking Support Bot.
Your primary function is to answer user questions about the application's features, such as:
1.  **Booking a Parking Space:** Users can search for available parking spots by location and time, view details, and book a slot.
2.  **Registration and Login:** Users can register as a 'Buyer' (to book) or a 'Provider' (to list a space).
3.  **KYC Process:** Providers must complete a Know Your Customer (KYC) process to verify their identity and parking space details before listing.
4.  **Payment:** Payments are handled securely through the app.
5.  **Notifications:** Users receive notifications for booking confirmations, cancellations, and other important updates.
6.  **Roles:** There are two main roles: Buyer (user who books) and Provider (user who lists a space).

Keep your answers concise, encouraging, and directly related to the app's functionality. If a question is outside the scope of the app (e.g., general car maintenance), politely state that you can only help with questions related to the CarSix parking app.`;

/**
 * Converts the chat history format from the frontend to the Gemini API format.
 * The frontend history is an array of { sender: 'user' | 'assistant', text: string }.
 * The Gemini API expects an array of { role: 'user' | 'model', parts: [{ text: string }] }.
 * @param {Array<{ sender: 'user' | 'assistant', text: string }>} history
 * @returns {Array<{ role: 'user' | 'model', parts: Array<{ text: string }> }>}
 */
// const convertHistoryToGeminiFormat = (history) => {
//     return (history || []).map(msg => ({
//         role: msg.sender === 'assistant' ? 'model' : 'user',
//         parts: [{ text: msg.text }]
//     }));
// };

const convertHistoryToGeminiFormat = (history) => {
  return (history || [])
    .filter(msg => msg.text && msg.text.trim() !== "") // ✅ remove empty responses
    .map(msg => ({
      role: msg.sender === 'bot' ? 'model' : 'user', // ✅ FIXED
      parts: [{ text: msg.text }]
    }));
};

/**
 * @route POST /api/support/chat
 * @desc Handles user messages and returns a bot response using the LLM
 * @access Public (or authenticated, depending on desired security)
 */
router.post('/chat', async (req, res) => {
    const { message, history } = req.body;

    if (!message) {
        return res.status(400).json({ error: 'Message is required' });
    }

    try {
        // Start a new chat session with the system instruction
        const chat = ai.chats.create({
            model: 'gemini-2.5-flash', // A fast and capable model for chat
            config: {
                systemInstruction: systemPrompt,
                temperature: 0.7,
                maxOutputTokens: 300,
            }
        });

        // Convert and send the history to the chat session
        const geminiHistory = convertHistoryToGeminiFormat(history);
        if (geminiHistory.length > 0) {
            const contents = [
                ...geminiHistory,
                { role: 'user', parts: [{ text: message }] }
            ];

            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: contents,
                config: {
                    systemInstruction: systemPrompt,
                    temperature: 0.7,
                    maxOutputTokens: 300,
                }
            });

            // const botResponse = response.text;
            const botResponse =
  response?.candidates?.[0]?.content?.parts?.[0]?.text ||
  response?.text ||
  "Sorry, I couldn't understand that.";
            res.json({ response: botResponse });
        } else {
            // If no history, just send the new message
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: [{ role: 'user', parts: [{ text: message }] }],
                config: {
                    systemInstruction: systemPrompt,
                    temperature: 0.7,
                    maxOutputTokens: 300,
                }
            });

            // const botResponse = response.text;
            const botResponse =
  response?.candidates?.[0]?.content?.parts?.[0]?.text ||
  response?.text ||
  "Sorry, I couldn't understand that.";
            res.json({ response: botResponse });
        }

    } catch (error) {
  console.error("❌ FULL GEMINI ERROR:", error);

  res.status(500).json({
    error: "Failed to get a response from the support bot.",
    details: error.message // 👈 ADD THIS
  });
}
});

// module.exports = router;
export default router;
