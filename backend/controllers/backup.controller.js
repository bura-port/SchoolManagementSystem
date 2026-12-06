const fs = require('fs');
const path = require('path');
const backups = require('../services/backupService');

exports.list = (req, res) => res.json(backups.list());

exports.create = async (req, res) => {
  try {
    const name = await backups.create('manual-');
    res.status(201).json({ name });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'The backup could not be created.' });
  }
};

exports.download = (req, res) => {
  const name = req.params.name;
  if (!backups.isValidName(name)) return res.status(400).json({ error: 'Invalid backup name' });
  const file = path.join(backups.folder, name);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Backup not found' });
  res.download(file, name);
};