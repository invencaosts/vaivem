import { PageHeader } from '@/components/admin/page-header'
import { WhatsappConnect } from '@/components/admin/whatsapp-connect'
import { requireAdmin } from '@/server/auth'

export default async function WhatsappPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'whatsapp')
  return (
    <>
      <PageHeader title="WhatsApp" description="O número que envia o código de acesso aos seus clientes." />
      <section className="max-w-4xl rounded-[28px] bg-white p-5 md:p-8">
        <WhatsappConnect online={store.whatsappOnline} phone={store.whatsappPhone} />
      </section>
    </>
  )
}
