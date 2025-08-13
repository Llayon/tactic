// import { GoogleGenAI, Type } from "@google/genai";
import { Character } from '../types';

// const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const fallbackCharacterDetails = {
    name: "Valen 'Rook' Kor",
    motivation: "To pay off a debt to a shadowy syndicate that saved their family.",
    backstory: "Rook grew up in the lower levels of a hive city, learning to strip ships for parts before they were cold. A deal gone wrong forced them off-world, and now they sell their skills to the highest bidder, forever looking over their shoulder.",
};

const getFallbackDetails = () => {
    console.warn("Using fallback character details. API calls are disabled for testing.");
    // To make testing easier, let's generate a slightly more unique name to distinguish characters.
    const randomSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
    return {
        ...fallbackCharacterDetails,
        name: `${fallbackCharacterDetails.name} (${randomSuffix})`,
    };
};

export const generateCharacterDetails = async (
  partialChar: Pick<Character, 'classId' | 'backgroundId' | 'pronouns'>
): Promise<Pick<Character, 'name' | 'motivation' | 'backstory'>> => {
  // API call is temporarily disabled for testing to avoid costs.
  return Promise.resolve(getFallbackDetails());
  
  /* ORIGINAL CODE:
  const prompt = `You are a character creation assistant for a gritty, solo sci-fi wargame called 'Five Parsecs From Home'. Generate a character with the following attributes: Class: ${partialChar.classId}, Background: ${partialChar.backgroundId}, Pronouns: ${partialChar.pronouns}. Provide a unique and compelling name, a short motivation (one sentence), and a brief backstory (2-3 sentences). The tone should be consistent with a lived-in, dangerous sci-fi universe. Do not use the provided class or background names in your response.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description: "A unique and compelling name for the character, potentially including a nickname."
            },
            motivation: {
              type: Type.STRING,
              description: "A single, concise sentence that describes the character's primary motivation."
            },
            backstory: {
              type: Type.STRING,
              description: "A brief, 2-3 sentence backstory that establishes the character's past and personality. The tone should be gritty and consistent with a dangerous sci-fi universe."
            },
          },
          required: ['name', 'motivation', 'backstory'],
        },
        temperature: 0.9,
      },
    });

    const text = response.text.trim();
    if (!text) {
        return getFallbackDetails();
    }
    
    const details = JSON.parse(text);
    return details;

  } catch (error) {
    console.error("Error generating character details with Gemini:", error);
    return getFallbackDetails();
  }
  */
};