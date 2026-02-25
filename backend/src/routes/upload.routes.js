import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const documentStore = new Map();
const storeDocument = (name, text) => documentStore.set(name, { name, text, uploadedAt: new Date().toISOString() });
const listDocuments = () => Array.from(documentStore.values());

const router = Router();

const storage = multer.diskStorage({
  destination: './data/uploads/',
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.txt', '.md', '.docx', '.doc'];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  },
});

router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No valid file uploaded (allowed: pdf, txt, md, docx)' });

  try {
    const filePath = req.file.path;
    const ext = path.extname(req.file.originalname).toLowerCase();
    let text = '';

    if (ext === '.pdf') {
      const pdfParse = (await import('pdf-parse/lib/pdf-parse.js')).default;
      const buf = fs.readFileSync(filePath);
      const data = await pdfParse(buf);
      text = data.text;
    } else if (ext === '.docx' || ext === '.doc') {
      const mammoth = (await import('mammoth')).default;
      const result = await mammoth.extractRawText({ path: filePath });
      text = result.value;
    } else {
      text = fs.readFileSync(filePath, 'utf8');
    }

    const filename = req.file.originalname;
    storeDocument(filename, text);

    res.json({
      success: true,
      filename,
      size: req.file.size,
      chars: text.length,
      message: `Document "${filename}" uploaded and ready for analysis`,
    });
  } catch (err) {
    res.status(500).json({ error: `Failed to parse file: ${err.message}` });
  }
});

router.get('/documents', (req, res) => {
  res.json({ documents: listDocuments() });
});

export default router;
