import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Termos e políticas — ZayonOTP",
  description: "Termos de uso, política de reembolso e política de privacidade da ZayonOTP.",
};

const UPDATED = "19 de dezembro de 2026";
const SUPPORT = "https://wa.me/5511960453298";

const sections = [
  { id: "termos", label: "Termos de uso" },
  { id: "reembolso", label: "Saldo e reembolso" },
  { id: "privacidade", label: "Privacidade (LGPD)" },
];

export default function PoliticasPage() {
  return (
    <main className="min-h-screen bg-[#050505] px-5 py-10 text-zinc-300 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm text-zinc-500 transition hover:text-white">
          ← ZayonOTP
        </Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Termos e políticas</h1>
        <p className="mt-2 text-sm text-zinc-500">Última atualização: {UPDATED}</p>

        <nav className="mt-6 flex flex-wrap gap-2">
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-sm text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              {s.label}
            </a>
          ))}
        </nav>

        <Section id="termos" title="1. Termos de uso">
          <p>
            A ZayonOTP (zayonotp.com) oferece o aluguel temporário de caixas de e-mail (Gmail e iCloud) e de números de
            telefone virtuais para o recebimento de códigos de verificação (OTP). Ao criar uma conta ou usar a plataforma,
            você concorda com estes termos.
          </p>
          <ul>
            <li>Você precisa ter pelo menos 18 anos e fornecer um e-mail válido. A conta é pessoal e intransferível.</li>
            <li>Você é responsável por manter sua senha e suas chaves de API em sigilo e por tudo que for feito com elas.</li>
            <li>
              As caixas e números são temporários: cada um fica disponível pelo período informado no momento da compra
              (prazo para o primeiro código e período do aluguel). Depois disso, o acesso termina.
            </li>
            <li>
              A quantidade de códigos por caixa depende do armazém escolhido e é mostrada antes da compra (por exemplo, um
              número limitado de códigos, ilimitado por algumas horas ou vários códigos em 24h).
            </li>
            <li>
              Não garantimos que um serviço de terceiros (Instagram, WhatsApp, etc.) vá aceitar a caixa ou o número, nem que
              uma conta criada continue ativa. Esses serviços têm regras próprias e podem bloquear contas a qualquer momento.
            </li>
          </ul>
          <h3>Uso proibido</h3>
          <p>É proibido usar a ZayonOTP para:</p>
          <ul>
            <li>fraudes, golpes, falsidade ideológica ou qualquer atividade ilegal;</li>
            <li>envio de spam, assédio, ou contornar bloqueios aplicados a você por outros serviços de forma abusiva;</li>
            <li>acessar contas, dados ou sistemas de terceiros sem autorização;</li>
            <li>tentar burlar a segurança, os limites ou os pagamentos da plataforma.</li>
          </ul>
          <p>
            Contas que violarem estas regras podem ser suspensas ou encerradas, com bloqueio do saldo envolvido no uso
            indevido, e as informações poderão ser fornecidas às autoridades quando exigido por lei.
          </p>
          <h3>Disponibilidade e responsabilidade</h3>
          <p>
            Trabalhamos para manter a plataforma no ar, mas ela pode ficar indisponível por manutenção ou falhas de
            fornecedores. Nossa responsabilidade se limita ao valor pago pelo pedido em questão.
          </p>
        </Section>

        <Section id="reembolso" title="2. Saldo e reembolso">
          <ul>
            <li>As compras são feitas com saldo da conta, adicionado por PIX. O depósito mínimo é informado na tela de recarga.</li>
            <li>
              <strong>Caixa de e-mail sem código:</strong> se nenhum código chegar dentro do prazo do pedido, o pedido é
              cancelado e o valor volta automaticamente para o seu saldo. Enquanto aguarda o primeiro código, você também pode
              cancelar e receber o reembolso.
            </li>
            <li>
              <strong>Número SMS sem código:</strong> se nenhum SMS chegar em até 20 minutos, o número é cancelado
              automaticamente com reembolso de 100% no saldo.
            </li>
            <li>
              Depois que um código é recebido, o pedido é considerado entregue e não é reembolsável, mesmo que o serviço de
              terceiros não aceite a conta criada.
            </li>
            <li>
              O saldo é usado dentro da plataforma e não é convertido em dinheiro. Em caso de cobrança indevida ou erro de
              processamento, fale com o suporte em até 7 dias para análise.
            </li>
          </ul>
        </Section>

        <Section id="privacidade" title="3. Privacidade (LGPD)">
          <p>
            Tratamos seus dados pessoais de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
          </p>
          <h3>Dados que coletamos</h3>
          <ul>
            <li>Cadastro: nome, e-mail e senha (armazenada de forma criptografada, nunca em texto puro).</li>
            <li>Uso: pedidos, códigos recebidos, depósitos, transações de saldo e chaves de API.</li>
            <li>Técnicos: endereço IP e dados de acesso, usados para segurança e prevenção de fraudes.</li>
          </ul>
          <h3>Para que usamos</h3>
          <ul>
            <li>prestar o serviço, processar pagamentos e reembolsos;</li>
            <li>proteger a conta (limite de tentativas de login, prevenção de fraude e abuso);</li>
            <li>dar suporte e cumprir obrigações legais.</li>
          </ul>
          <h3>Com quem compartilhamos</h3>
          <p>
            Apenas com os parceiros necessários para o funcionamento: o processador de pagamentos PIX, o fornecedor das
            caixas e números (que não recebe seus dados de cadastro) e a infraestrutura de hospedagem. Não vendemos seus dados.
          </p>
          <h3>Cookies</h3>
          <p>Usamos apenas cookies essenciais para manter você conectado. Não usamos cookies de publicidade.</p>
          <h3>Retenção e seus direitos</h3>
          <p>
            Guardamos os dados enquanto a conta estiver ativa e pelo tempo exigido por lei. Você pode pedir acesso, correção
            ou exclusão dos seus dados a qualquer momento pelo suporte.
          </p>
        </Section>

        <Section id="contato" title="Contato">
          <p>
            Dúvidas, suporte ou pedidos sobre seus dados:{" "}
            <a href={SUPPORT} target="_blank" rel="noopener noreferrer">
              WhatsApp (11) 96045-3298
            </a>
            .
          </p>
          <p>Podemos atualizar estas políticas; a data no topo indica a versão atual.</p>
        </Section>
      </div>
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section
      id={id}
      className="mt-10 scroll-mt-6 space-y-3 border-t border-white/[0.08] pt-8 text-[15px] leading-relaxed [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 [&_h3]:pt-2 [&_h3]:font-semibold [&_h3]:text-white [&_li]:pl-1 [&_strong]:text-white [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5"
    >
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}
