const readline = require('readline');
const bcrypt = require('bcryptjs');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

rl.question('Enter admin password: ', async (password) => {
  rl.close();
  if (!password) {
    console.error('No password entered.');
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 12);
  console.log('\nPaste this into your .env as ADMIN_PASSWORD_HASH:\n');
  console.log(hash);
});
