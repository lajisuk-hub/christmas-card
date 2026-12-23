import { clean, saveCard } from '../../../lib/store';

export const runtime = 'nodejs';

export async function POST(req) {
  try {
    const card = clean(await req.json());
    if (!card.name) return Response.json({ error: '어린이집 이름을 적어 주세요.' }, { status: 400 });
    return Response.json({ code: await saveCard(card) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: '카드를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.' }, { status: 500 });
  }
}
