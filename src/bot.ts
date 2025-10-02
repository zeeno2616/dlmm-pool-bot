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
    .setDescription(`Found **${pools.length}** Meteora DLMM for token: \`${shortenAddress(tokenCA)}\``)
    .setColor(0x00D9FF)
    .setTimestamp()
    .setFooter({ text: 'Data from Meteora DLMM API' });

  const sortedPools = [...pools].sort((a, b) => b.tvl - a.tvl);

  const poolsToShow = sortedPools.slice(0, 10);

  const poolsList = poolsToShow.map((pool, index) => {
    const tvl = pool.tvl > 0
      ? `${formatNumber(pool.tvl)}`
      : '$0.0';

    const fee = parseFloat(pool.baseFeePercent.replace('%', ''));

    const poolUrl = `https://app.meteora.ag/pools/${pool.poolAddress}`;

    return `${index + 1}. **[${pool.tokenXSymbol}-${pool.tokenYSymbol}](${poolUrl})** ${pool.binStep}/${fee} - LIQ: \`${tvl}\``;
  }).join('\n');

  embed.addFields({
    name: '\u200B',
    value: poolsList,
    inline: false,
  });

  if (pools.length > 10) {
    embed.addFields({
      name: '📊 More Pools',
      value: `Showing top 10 of ${pools.length} pools sorted by liquidity.`,
      inline: false,
    });
  }

  return embed;
}

function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  } else {
    return num.toFixed(1);
  }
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