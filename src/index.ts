import fetch from 'node-fetch';

interface MeteoraPool {
    address: string;
    name: string;
    mint_x: string;
    mint_y: string;
    reserve_x: string;
    reserve_y: string;
    reserve_x_amount: number;
    reserve_y_amount: number;
    bin_step: number;
    base_fee_percentage: string;
    max_fee_percentage: string;
    protocol_fee_percentage: string;
    liquidity: string;
    reward_mint_x: string;
    reward_mint_y: string;
    fees_24h: number;
    today_fees: number;
    trade_volume_24h: number;
    cumulative_trade_volume: string;
    cumulative_fee_volume: string;
    current_price: number;
    apr: number;
    apy: number;
    farm_apr: number;
    farm_apy: number;
    hide: boolean;
}

interface TokenMetadata {
    symbol: string;
    name: string;
    decimals: number;
    logoURI?: string;
}

export interface PoolDisplayInfo {
    poolAddress: string;
    poolName: string;
    binStep: number;
    baseFeePercent: string;
    tokenX: string;
    tokenY: string;
    tokenXSymbol: string;
    tokenYSymbol: string;
    tvl: number;
    liquidity?: string;
    volume24h?: number;
}

export async function fetchAllPools(): Promise<MeteoraPool[]> {
    const API_URL = 'https://dlmm-api.meteora.ag/pair/all';

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error(`API request failed with status ${response.status}`);
        }

        const data = await response.json() as MeteoraPool[];
        return data;
    } catch (error) {
        console.error('Error fetching pools:', error);
        return [];
    }
}

export async function fetchTokenMetadata(): Promise<Map<string, TokenMetadata>> {
    const TOKENS_URL = 'https://token.jup.ag/strict';

    try {
        const response = await fetch(TOKENS_URL);

        if (!response.ok) {
            throw new Error(`Token API request failed with status ${response.status}`);
        }

        const tokens = await response.json() as TokenMetadata[];
        const tokenMap = new Map<string, TokenMetadata>();

        tokens.forEach(token => {
            if (token.symbol) {
                tokenMap.set(token.name, token);
            }
        });

        return tokenMap;
    } catch (error) {
        console.error('Error fetching token metadata:', error);
        return new Map();
    }
}

export function filterPoolsByToken(pools: MeteoraPool[], tokenCA: string): MeteoraPool[] {
    const normalizedCA = tokenCA.trim();

    return pools.filter(pool =>
        pool.mint_x === normalizedCA || pool.mint_y === normalizedCA
    );
}

export function formatPoolInfo(pool: MeteoraPool): PoolDisplayInfo {
    const tvl = parseFloat(pool.liquidity) || 0;
    const nameParts = pool.name.split('-').map(s => s.trim());

    return {
        poolAddress: pool.address,
        poolName: pool.name,
        binStep: pool.bin_step,
        baseFeePercent: pool.base_fee_percentage,
        tokenX: shortenAddress(pool.mint_x),
        tokenY: shortenAddress(pool.mint_y),
        tokenXSymbol: nameParts[0] || 'Unknown',
        tokenYSymbol: nameParts[1] || 'Unknown',
        tvl: tvl,
        liquidity: pool.liquidity,
        volume24h: pool.trade_volume_24h
    };
}

function shortenAddress(address: string): string {
    if (address.length <= 12) return address;
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

export async function getPoolsForToken(tokenCA: string): Promise<PoolDisplayInfo[]> {
    const allPools = await fetchAllPools();

    if (allPools.length === 0) {
        return [];
    }

    const matchedPools = filterPoolsByToken(allPools, tokenCA);

    console.log(`\n=== MATCHED POOLS (${matchedPools.length}) ===`);
    console.log(JSON.stringify(matchedPools.slice(0, 2), null, 2));
    console.log('=== END MATCHED POOLS ===\n');

    return matchedPools.map(formatPoolInfo);
}

function displayPoolsInConsole(pools: PoolDisplayInfo[], tokenCA: string): void {
    console.log('\n' + '='.repeat(90));
    console.log(`Pools for Token: ${tokenCA}`);
    console.log('='.repeat(90) + '\n');

    if (pools.length === 0) {
        console.log('No pools found for this token address.\n');
        return;
    }

    console.log(`Found ${pools.length} pool(s):\n`);

    const sortedPools = [...pools].sort((a, b) => b.tvl - a.tvl);

    sortedPools.forEach((pool, index) => {
        const tvl = pool.tvl > 0
            ? `$${formatNumber(pool.tvl)}`
            : '$0.0';

        const fee = parseFloat(pool.baseFeePercent.replace('%', '')) || 0;

        console.log(
            `${index + 1}. ${pool.tokenXSymbol}-${pool.tokenYSymbol} ${pool.binStep}/${fee} - LIQ: ${tvl}`
        );
    });

    console.log('\n');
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

async function main() {
    const tokenCA = process.argv[2];

    if (!tokenCA) {
        console.error('\n❌ Error: Please provide a token contract address');
        console.log('\nUsage: node dist/index.js <TOKEN_CONTRACT_ADDRESS>\n');
        console.log('Example: node dist/index.js So11111111111111111111111111111111111111112\n');
        process.exit(1);
    }

    console.log('\n🔍 Searching for pools...\n');

    const pools = await getPoolsForToken(tokenCA);
    displayPoolsInConsole(pools, tokenCA);
}

if (require.main === module) {
    main().catch(error => {
        console.error('\n❌ Fatal error:', error);
        process.exit(1);
    });
}