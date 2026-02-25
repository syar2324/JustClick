import { ChatOllama } from '@langchain/ollama';
import { OllamaEmbeddings } from '@langchain/ollama';
import axios from 'axios';
import { config } from '../config/index.js';

export class OllamaClient {
  constructor() {
    this.baseUrl = config.ollama.baseUrl;
    this.models = {};
  }

  getModel(modelName) {
    if (!this.models[modelName]) {
      this.models[modelName] = new ChatOllama({
        baseUrl: this.baseUrl,
        model: modelName,
        temperature: 0.7,
        streaming: true,
      });
    }
    return this.models[modelName];
  }

  getDefaultModel() { return this.getModel(config.ollama.defaultModel); }
  getCodeModel() { return this.getModel(config.ollama.codeModel); }
  getFastModel() { return this.getModel(config.ollama.fastModel); }
  getVisionModel() { return this.getModel(config.ollama.visionModel); }

  getEmbeddings() {
    return new OllamaEmbeddings({
      baseUrl: this.baseUrl,
      model: 'nomic-embed-text',
    });
  }

  async listModels() {
    try {
      const res = await axios.get(`${this.baseUrl}/api/tags`);
      return res.data.models || [];
    } catch {
      return [];
    }
  }

  async isRunning() {
    try {
      await axios.get(`${this.baseUrl}/api/tags`, { timeout: 3000 });
      return true;
    } catch {
      return false;
    }
  }

  async pullModel(modelName) {
    const res = await axios.post(`${this.baseUrl}/api/pull`, { name: modelName });
    return res.data;
  }
}

export const ollamaClient = new OllamaClient();
