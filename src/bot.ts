import { Client, GatewayIntentBits, EmbedBuilder, Message } from 'discord.js';
import { getPoolsForToken, PoolDisplayInfo } from './index';
import dotenv from 'dotenv';

dotenv.config();

const SOLANA_ADDRESS_REGEX = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once('ready', () => {
  console.log(`✅ Bot is online as ${client.user?.tag}`);
  console.log(`🔍 Automatically detecting Solana token addresses...`);
  console.log(`📝 Just paste a token CA in any channel!\n`);
});

client.on('messageCreate', async (message: Message) => {
  if (message.author.bot) return;

  const matches = message.content.match(SOLANA_ADDRESS_REGEX);
  
  if (!matches || matches.length === 0) return;

  const tokenCA = matches[0];

  if (tokenCA.length < 32 || tokenCA.length > 44) return;

  await handleTokenAddress(message, tokenCA);
});

async function handleTokenAddress(message: Message, tokenCA: string) {
  await message.react('🔍').catch(() => {});

  try {
    const pools = await getPoolsForToken(tokenCA);

    await message.reactions.cache.get('🔍')?.users.remove(client.user!.id).catch(() => {});

    if (pools.length === 0) {
      await message.react('❌').catch(() => {});
      await message.reply('No pools found for this token address.');
      return;
    }

    const embed = createPoolsEmbed(tokenCA, pools);

    await message.react('✅').catch(() => {});

    await message.reply({ embeds: [embed] });

  } catch (error) {
    console.error('Error fetching pools:', error);
    await message.react('❌').catch(() => {});
    await message.reply('An error occurred while fetching pool data. Please try again later.');
  }
}


function createPoolsEmbed(tokenCA: string, pools: PoolDisplayInfo[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('🌊 Meteora DLMM Pools')
    .setDescription(`Found **${pools.length}** pool(s) for token:\n\`${shortenAddress(tokenCA)}\``)
    .setColor(0x00D9FF)
    .setTimestamp()
    .setFooter({ text: 'Data from Meteora DLMM API' });

  const poolsToShow = pools.slice(0, 10);

  poolsToShow.forEach((pool, index) => {
    const tvl = pool.tvl > 0
      ? `$${pool.tvl.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
      : 'N/A';

    const volume = pool.volume24h
      ? `$${pool.volume24h.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
      : 'N/A';

    embed.addFields({
      name: `${index + 1}. Pool ${pool.poolAddress}`,
      value:
        `**Pair:** \`${pool.tokenX}\` ↔ \`${pool.tokenY}\`\n` +
        `**Bin Step:** ${pool.binStep} | **Fee:** ${pool.baseFeePercent}\n` +
        `**TVL:** ${tvl} | **Volume 24h:** ${volume}`,
      inline: false,
    });
  });

  if (pools.length > 10) {
    embed.addFields({
      name: '📊 More Pools Available',
      value: `Showing 10 of ${pools.length} pools. Use the CLI tool for complete results.`,
      inline: false,
    });
  }

  return embed;
}

function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

const token = process.env.DISCORD_BOT_TOKEN;

if (!token) {
  console.error('❌ Error: DISCORD_BOT_TOKEN environment variable is not set!');
  console.log('\nPlease create a .env file with:');
  console.log('DISCORD_BOT_TOKEN=your_bot_token_here\n');
  process.exit(1);
}

client.login(token).catch(error => {
  console.error('❌ Failed to login:', error);
  process.exit(1);
});