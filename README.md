# AHO — All Home Orders

منصة طلبات وتوصيل عربية (RTL) بالكامل: تطبيق عميل native، تطبيق كابتن، ولوحة تشغيل ويب، كلها متصلة بالباك إند الرسمي.

- **الباك إند الرسمي**: `https://www.aho-eg.com/api`
- **تطبيق Android**: `com.mohamedessa.aho` — [Google Play](https://play.google.com/store/apps/details?id=com.mohamedessa.aho)
- **إصدار الموبايل**: 2.2.12 (versionCode 36)

## المعمارية

```text
┌──────────────────────┐   ┌──────────────────────┐
│  Customer app (Expo) │   │  Rider kit (Expo)    │
│  mobile/             │   │  rider/              │
└──────────┬───────────┘   └──────────┬───────────┘
           │ HTTPS                    │
┌──────────▼──────────────────────────▼───────────┐
│  Web layer (TanStack Start)  src/               │
│  • /api/proxy  • payments  • maps proxy  • admin │
└──────────────────────┬──────────────────────────┘
                       │ HTTPS
            ┌──────────▼───────────┐
            │  AHO backend (REST)  │
            └──────────────────────┘
```

## الإعداد

```bash
bun install --frozen-lockfile
bun run dev        # http://localhost:8080
```

## التشغيل

| الأمر | الغرض |
| --- | --- |
| `bun run dev` | تشغيل طبقة الويب محليًا |
| `bun run build` | بناء نسخة الإنتاج من تطبيق الويب |
| `bun run lint` | فحص الكود |
| `cd mobile && bun start` | تشغيل تطبيق العميل |
| `cd mobile && bunx vitest run` | اختبارات تطبيق العميل |

## بنية المستودع

| مسار | الغرض |
| --- | --- |
| `src/` | طبقة الويب: الصفحات، الـ API، الدفع، لوحة الإدارة |
| `mobile/` | تطبيق العميل (Expo / React Native) — راجع `mobile/README.md` |
| `rider/` | حزمة تكامل شاشات الكابتن (الكشك والمارت) |
| `shared/` | عقود ومنطق مشترك بين الويب والموبايل |
| `supabase/` | إعدادات وترحيلات قاعدة البيانات |
| `scripts/` | أتمتة الفحص الأمني والـ CI |
| `AGENTS.md` | القرارات التقنية المعتمدة |

## اتفاقيات العمل

- مدير الحزم المعتمد هو Bun وملف `bun.lock` فقط.
- الفلوس كلها بالقرش، والسيرفر الرسمي هو مصدر الأسعار والحالات.
- TypeScript strict، وكل نص عربي جديد في الموبايل له ترجمة إنجليزية.
- الأسرار والمفاتيح لا تُرفع للمستودع أبدًا.
- زيادة `expo.version` و`versionCode` مع كل إصدار للمستخدم.

---
© AHO — All Home Orders. جميع الحقوق محفوظة. كود خاص وغير مرخّص للاستخدام الخارجي.
