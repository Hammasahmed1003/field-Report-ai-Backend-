const nodemailer = require("nodemailer");
const { env } = require("./env");

let transporter;

const getMailer = () => {
  if (transporter) {
    return transporter;
  }

  if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASS) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT),
    secure: Number(env.SMTP_PORT) === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  return transporter;
};

const sendOtpEmail = async ({ to, subject, otp, purpose }) => {
  const mailer = getMailer();

  if (!mailer) {
    return false;
  }

  await mailer.sendMail({
    from: env.SMTP_FROM || env.SMTP_USER,
    to,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto;">
        <h2>${subject}</h2>
        <p>Your OTP for ${purpose.replace("_", " ")} is:</p>
        <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${otp}</p>
        <p>This OTP will expire in ${env.OTP_EXPIRY_MINUTES} minutes.</p>
      </div>
    `,
  });

  return true;
};

module.exports = {
  sendOtpEmail,
};
