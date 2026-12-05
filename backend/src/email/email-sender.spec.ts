import { Logger } from '@nestjs/common';

const createTransport = jest.fn();
const createTestAccount = jest.fn();
const getTestMessageUrl = jest.fn();
const sendMail = jest.fn();

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: (...args: unknown[]) => createTransport(...args),
    createTestAccount: (...args: unknown[]) => createTestAccount(...args),
    getTestMessageUrl: (...args: unknown[]) => getTestMessageUrl(...args),
  },
}));

// Imported after the mock so SmtpEmailSender picks up the mocked module.
import { SmtpEmailSender } from './email-sender';

describe('SmtpEmailSender', () => {
  const originalEnv = { ...process.env };
  let logLog: jest.SpyInstance;
  let logWarn: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_FROM;
    delete process.env.BREVO_API_KEY;
    delete process.env.EMAIL_FROM;
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({ messageId: 'abc' });
    logLog = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = originalEnv;
    logLog.mockRestore();
    logWarn.mockRestore();
  });

  it('uses real SMTP from env vars when SMTP_HOST is configured, and never touches the test-account API', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '2525';
    process.env.SMTP_USER = 'team@example.com';
    process.env.SMTP_PASSWORD = 'secret';
    process.env.SMTP_FROM = 'noreply@example.com';
    const sender = new SmtpEmailSender();

    await sender.send({ to: 'user@example.com', subject: 'Hi', text: 'Hello' });

    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 2525,
      auth: { user: 'team@example.com', pass: 'secret' },
    });
    expect(createTestAccount).not.toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledWith({ from: 'noreply@example.com', to: 'user@example.com', subject: 'Hi', text: 'Hello' });
  });

  it('falls back to a cached Ethereal test account when SMTP_HOST is not configured', async () => {
    createTestAccount.mockResolvedValue({
      user: 'ethereal-user',
      pass: 'ethereal-pass',
      smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
    });
    const sender = new SmtpEmailSender();

    await sender.send({ to: 'user@example.com', subject: 'Hi', text: 'Hello' });
    await sender.send({ to: 'user2@example.com', subject: 'Hi again', text: 'Hello again' });

    expect(createTestAccount).toHaveBeenCalledTimes(1); // the transporter is built once and reused
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(logWarn).toHaveBeenCalledTimes(1);
  });

  it('refuses to fall back to a test inbox in production — real users must not silently get nothing', async () => {
    process.env.NODE_ENV = 'production';
    const sender = new SmtpEmailSender();

    await expect(sender.send({ to: 'user@example.com', subject: 'Hi', text: 'Hello' })).rejects.toThrow(
      'SMTP_HOST is not configured in production',
    );
    expect(createTestAccount).not.toHaveBeenCalled();
  });

  describe('with BREVO_API_KEY', () => {
    let fetchMock: jest.SpyInstance;
    const email = { to: 'user@example.com', subject: 'Hi', text: 'Hello' };

    beforeEach(() => {
      process.env.BREVO_API_KEY = 'test-key';
      process.env.EMAIL_FROM = 'team@example.com';
      process.env.SMTP_HOST = 'smtp.example.com';
      fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }));
    });

    afterEach(() => fetchMock.mockRestore());

    it('sends over the HTTPS API and never opens SMTP', async () => {
      await new SmtpEmailSender().send(email);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.brevo.com/v3/smtp/email');
      expect(init.headers).toMatchObject({ 'api-key': 'test-key' });
      expect(JSON.parse(init.body as string)).toEqual({
        sender: { email: 'team@example.com' },
        to: [{ email: 'user@example.com' }],
        subject: 'Hi',
        textContent: 'Hello',
      });
      expect(createTransport).not.toHaveBeenCalled();
    });

    it('fails when Brevo refuses, without putting the key in the message', async () => {
      fetchMock.mockResolvedValue(new Response('{}', { status: 401 }));

      await expect(new SmtpEmailSender().send(email)).rejects.toThrow(/^Brevo refused the email \(HTTP 401\)$/);
    });

    it('fails without a sender address', async () => {
      delete process.env.EMAIL_FROM;

      await expect(new SmtpEmailSender().send(email)).rejects.toThrow('EMAIL_FROM is not configured');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it('logs a preview URL for a sent test-inbox email, never credentials', async () => {
    createTestAccount.mockResolvedValue({
      user: 'ethereal-user',
      pass: 'ethereal-pass',
      smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
    });
    getTestMessageUrl.mockReturnValue('https://ethereal.email/message/abc');
    const sender = new SmtpEmailSender();

    await sender.send({ to: 'user@example.com', subject: 'Hi', text: 'Hello' });

    expect(logLog).toHaveBeenCalledWith(expect.stringContaining('https://ethereal.email/message/abc'));
    const loggedText = logLog.mock.calls.flat().join(' ');
    expect(loggedText).not.toContain('ethereal-pass');
  });
});
