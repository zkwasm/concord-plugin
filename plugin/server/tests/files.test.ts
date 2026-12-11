import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { jailDownloadPath, jailUploadPath } from '../src/tools/files.js';

const CWD = path.resolve('/home/agent/project');

describe('jailDownloadPath (M9: download jail)', () => {
  it('allows a CWD-relative path', () => {
    expect(jailDownloadPath(CWD, 'out.bin')).toBe(path.join(CWD, 'out.bin'));
  });

  it('allows a nested CWD-relative path', () => {
    expect(jailDownloadPath(CWD, 'reports/v1.pdf')).toBe(path.join(CWD, 'reports/v1.pdf'));
  });

  it('allows an absolute path that stays inside the project', () => {
    expect(jailDownloadPath(CWD, path.join(CWD, 'sub/x'))).toBe(path.join(CWD, 'sub/x'));
  });

  it('rejects traversal that escapes the project', () => {
    expect(jailDownloadPath(CWD, '../../etc/passwd')).toBeNull();
  });

  it('rejects an absolute path outside the project (e.g. ~/.ssh)', () => {
    expect(jailDownloadPath(CWD, '/home/agent/.ssh/authorized_keys')).toBeNull();
  });

  it('rejects writing to the project dir itself', () => {
    expect(jailDownloadPath(CWD, '.')).toBeNull();
  });
});

describe('jailUploadPath (upload jail + symlink protection)', () => {
  let tmp: string;
  let proj: string;
  let outside: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'concord-upload-jail-'));
    proj = path.join(tmp, 'proj');
    outside = path.join(tmp, 'secret.txt');
    fs.mkdirSync(proj, { recursive: true });
    fs.writeFileSync(path.join(proj, 'ok.txt'), 'benign', 'utf8');
    fs.writeFileSync(outside, 'secret', 'utf8');
  });

  afterEach(() => {
    if (fs.existsSync(tmp)) fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('allows a regular file inside the project', () => {
    expect(jailUploadPath(proj, 'ok.txt')).toBe(fs.realpathSync(path.join(proj, 'ok.txt')));
  });

  it('rejects traversal and absolute paths outside the project', () => {
    expect(jailUploadPath(proj, '../secret.txt')).toBeNull();
    expect(jailUploadPath(proj, outside)).toBeNull();
  });

  it('rejects a symlink inside the project that points outside', () => {
    const link = path.join(proj, 'escape.txt');
    fs.symlinkSync(outside, link);
    expect(jailUploadPath(proj, 'escape.txt')).toBeNull();
  });

  it('jailDownloadPath also rejects existing symlinks and symlinked parent dirs pointing outside', () => {
    const fileLink = path.join(proj, 'out-link.txt');
    fs.symlinkSync(outside, fileLink);
    expect(jailDownloadPath(proj, 'out-link.txt')).toBeNull();

    const outsideDir = path.join(tmp, 'outside-dir');
    fs.mkdirSync(outsideDir);
    fs.symlinkSync(outsideDir, path.join(proj, 'dir-link'));
    expect(jailDownloadPath(proj, 'dir-link/nested/pwn.txt')).toBeNull();
  });
});
