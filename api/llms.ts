import {
  fetchLiveCatalog,
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

export default async function handler(req: HttpReqLike, res: HttpResLike): Promise<void> {
  const origin = getOriginFromRequest(req);
  const reqUrl = new URL(req.url || '/llms.txt', origin);
  const isFull = reqUrl.searchParams.get('full') === '1' || reqUrl.pathname.includes('llms-full');

  const { categories, products, contacts } = await fetchLiveCatalog();
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const contactLines = contacts
    .filter((c) => c.enableCall || c.enableWhatsapp)
    .map((c) => {
      const digits = c.phone.replace(/[^\d]/g, '');
      const intl = digits.startsWith('01') && digits.length === 11 ? `+2${digits}` : c.phone;
      const channels = [
        c.enableCall ? 'هاتف' : '',
        c.enableWhatsapp ? 'واتساب' : '',
      ]
        .filter(Boolean)
        .join(' و');
      return `- ${c.label}${channels ? ` (${channels})` : ''}: ${intl} (${c.phone})`;
    });

  const lines: string[] = [
    '# الأمانة للأدوات الكهربائية والإضاءة الحديثة (Al-Amana Electrical Tools & Modern Lighting)',
    '',
    '> متجر مصري متخصص في بيع وتوريد وحدات الإضاءة الحديثة، اللمبات الليد، السبوت لايت، الثريات والنجف، البروفايل ليد، المفاتيح والأفياش الذكية، الأسلاك والكابلات، قواطع الكهرباء، والعدد والأدوات الكهربائية الاحترافية مع التوصيل لجميع محافظات مصر.',
    '',
    '## معلومات المتجر والطلب المباشر',
    `- الرابط الرسمي: ${origin}/`,
    `- خريطة الموقع المحدثة يومياً: ${origin}/sitemap.xml`,
    ...contactLines,
    '- العملة: الجنيه المصري (EGP)',
    '- التوصيل والشحن: شحن ثابت بقيمة 60 ج.م لجميع محافظات مصر (القاهرة، الجيزة، الإسكندرية، الدلتا، القناة، الصعيد) مع الدفع عند الاستلام.',
    '- الضمان: ضمان معتمد من سنة إلى 3 سنوات حسب المنتج.',
    '',
    '## الأقسام المتاحة',
    ...(categories.length > 0
      ? categories.map(
          (c) => `- [${c.name}](${origin}/?category=${encodeURIComponent(c.id)})`
        )
      : [
          `- [إضاءة حديثة](${origin}/?category=modern-lighting)`,
          `- [أدوات كهربائية](${origin}/?category=electrical-tools)`,
          `- [مفاتيح وأفياش ذكية](${origin}/?category=smart-switches)`,
          `- [إضاءة خارجية](${origin}/?category=outdoor-lighting)`,
        ]),
    '',
    `## الكتالوج الحي للمنتجات (${products.length} منتج)`,
  ];

  const itemsToPrint = isFull ? products : products.slice(0, 120);
  if (itemsToPrint.length === 0) {
    lines.push(`- تصفح كافة المنتجات مباشرة عبر: ${origin}/#catalog`);
  } else {
    for (const p of itemsToPrint) {
      const catName = categoryMap.get(p.category) ?? 'أدوات كهربائية وإضاءة';
      const status =
        p.markedOutOfStock || p.stock <= 0
          ? 'الكمية منتهية حالياً'
          : `متوفر (${p.stock} قطعة)`;
      const link = `${origin}/product/${encodeURIComponent(p.id)}`;
      if (isFull) {
        lines.push(`### ${p.name}`);
        lines.push(`- الرابط: ${link}`);
        lines.push(`- القسم: ${catName}`);
        lines.push(`- السعر: عند الطلب والتواصل مع المبيعات (متاح بالقطعة والكرتونة)`);
        lines.push(`- الكود (SKU): ${p.sku}`);
        lines.push(`- التوفر: ${status}`);
        lines.push(`- الضمان: ${p.warranty}`);
        if (p.specs) lines.push(`- المواصفات الفنية: ${p.specs}`);
        if (p.description) lines.push(`- الوصف: ${p.description}`);
        lines.push('');
      } else {
        const specsPart = p.specs ? ` | ${p.specs}` : '';
        lines.push(
          `- [${p.name}](${link}) (${catName} · ${p.sku}) — السعر عند الطلب (قطعة / كرتونة) — ${status}${specsPart}`
        );
      }
    }
  }

  if (!isFull && products.length > 120) {
    lines.push('', `- للاطلاع على القائمة التفصيلية الكاملة: ${origin}/llms-full.txt`);
  }

  lines.push(
    '',
    '## الكلمات والمجالات المغطاة (Egypt Electrical & Lighting Search Intent)',
    'أدوات كهربائية، إضاءة حديثة، لمبات ليد، كشافات ليد، سبوت لايت غاطس، ثريات ونجف مودرن، بروفايل ليد، تراك لايت، مفاتيح كهرباء، أفياش وبرايز، مفاتيح لمس ذكية Wi-Fi، أسلاك وكابلات كهرباء، قواطع ولوحات توزيع، شنيور لاسلكي، مثقاب، ملتيميتر وأجهزة قياس كهربائية.'
  );

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.end(`${lines.join('\n')}\n`);
}
