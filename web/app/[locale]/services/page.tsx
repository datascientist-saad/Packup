import { Story } from '@/components/Story';
import { Locale } from '@/lib/types';

export default function ServicesPage({ params }: { params: { locale: Locale } }) {
  const ar = params.locale === 'ar';
  return (
    <Story
      kicker={ar ? 'الخدمات' : 'Services'}
      title={ar ? 'توريد، تخزين، وتوصيل.' : 'Source it. Store it. Schedule it.'}
      paragraphs={ar ? [
        'توريد التغليف يعني الشراء من مصانع موثّقة في قطر: سعر قائمة داخل الحد، أو عرض سعر عندما لا يوجد سعر أو الكمية أكبر من حد الشراء المباشر.',
        'تخزين المخزون يبقي الكرتون المطبوع جاهزاً حتى تطلبه الفروع، بدل أن يملأ مطبخك.',
        'جدولة التوصيل ترسل الدفعة إلى مطبخ أو مستودع أو فرع، والعنوان يُحفظ على الطلب.',
      ] : [
        'Source packaging from verified Qatar factories. A list price buys inside the minimum and the direct-purchase limit. Outside that, the same product is a quote.',
        'Store stock keeps printed board ready until a branch calls it down, instead of filling the kitchen.',
        'Schedule delivery sends the batch to a kitchen, warehouse or branch. The address is snapshotted onto the order.',
      ]}
    />
  );
}
