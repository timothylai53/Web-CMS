import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { generateCateringRecommendation } from '../services/geminiService.js';
import { Package } from '../models/Menu.js'; // 确保路径正确
import { limit } from '../middleware/security.js';

const router = express.Router();

// Login required: every request costs Gemini API quota
router.post('/chat', authenticate, limit('assistant'), async (req, res) => {
  try {
    const { message } = req.body;

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ message: 'Message is required', error: 'Message is required' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ message: 'Message is too long (max 1000 characters)' });
    }

    // 1. 抓取最全的数据库数据 (新增了 state, address, serviceLocations 等关键字段)
    // Only recommend packages from approved, active providers
    const packages = (await Package.find()
      .populate('providerId', 'businessName state address serviceLocations phone approvalStatus isActive')
      .lean())
      .filter(pkg => pkg.providerId?.approvalStatus === 'approved' && pkg.providerId?.isActive !== false);
    
    console.log(`[AI Chat] Processing request, found ${packages.length} packages in database.`);

    // 2. 呼叫 AI
    const aiReply = await generateCateringRecommendation(message, packages);

    // 3. 防御性容错机制
    if (!aiReply || aiReply.trim() === "") {
      console.warn("[AI Chat] AI returned an empty string.");
      return res.json({ 
        reply: "I am currently unable to generate a recommendation. Please browse the packages below or contact the providers directly for assistance." 
      });
    }

    console.log("[AI Chat] Reply generated successfully.");
    res.json({ reply: aiReply });

  } catch (error) {
    console.error("❌ AI Route Error:", error);
    res.status(200).json({ 
      reply: "The AI assistant is temporarily offline. Please browse the recommended packages below!" 
    });
  }
});

export default router;