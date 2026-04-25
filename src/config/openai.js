const OpenAI = require("openai");
const { env } = require("./env");

let client = null;

const getOpenAIClient = () => {
  if (!env.OPENAI_API_KEY) {
    return null;
  }

  if (!client) {
    client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
    });
  }

  return client;
};

module.exports = {
  getOpenAIClient,
};
