/**
 * Emojis offered as icons, by group, with search words in English and Portuguese. One line per
 * emoji: the emoji, then its words. A node's `icon` holds the emoji itself (any emoji is accepted,
 * see `isEmoji` in ./index; these are the ones the picker lists).
 */
const RAW: Record<string, string> = {
  smileys: `
😀 smile happy sorriso feliz alegre
😂 laugh joy rir risada engracado
🙂 slight smile sorriso leve
😉 wink piscadela
😍 love apaixonado amor
🤩 star struck uau incrivel
🤔 thinking pensando duvida hmm
🤯 mind blown explodindo surpreso chocado
😎 cool legal oculos
🥳 party festa celebrar comemorar
😴 sleep sono dormindo cansado
😢 sad triste choro
😡 angry bravo raiva
😱 scream medo susto
🤗 hug abraco
🙄 eye roll revirar olhos
😅 sweat smile nervoso alivio
🤓 nerd estudo geek
😇 angel anjo inocente
🤝 handshake acordo parceria aperto de maos negocio
👍 thumbs up joinha curtir aprovado
👎 thumbs down nao gostei reprovado
👏 clap palmas aplauso parabens
🙌 raised hands celebrar viva
🙏 pray please obrigado por favor
💪 strong forte musculo forca
👀 eyes olhos ver olhar atencao
👋 wave ola tchau aceno
✌️ peace paz vitoria
👉 point right apontar direita
☝️ point up apontar cima importante
✋ hand stop mao parar
`,
  people: `
👤 user usuario pessoa silhueta
👥 users usuarios pessoas grupo
🧑‍💻 developer programador dev tecnologia
👩‍💼 office worker executiva gestora negocio
👨‍🏫 teacher professor aula
👩‍🔬 scientist cientista pesquisa
👨‍⚕️ doctor medico saude
👷 construction worker obra engenheiro
🧑‍🎨 artist artista designer
🧑‍🚀 astronaut astronauta espaco
🕵️ detective detetive investigar
🦸 superhero heroi
🧙 wizard mago magia
👶 baby bebe crianca
🧒 child crianca filho
👪 family familia
🧠 brain cerebro mente inteligencia pensar ideia
❤️ heart coracao amor
💔 broken heart coracao partido
💬 speech balloon conversa chat mensagem comentario
💭 thought pensamento ideia
🗣️ speaking falar discurso apresentacao
`,
  nature: `
🌱 seedling broto crescimento inicio planta
🌳 tree arvore natureza
🌲 evergreen pinheiro floresta
🌴 palm palmeira praia ferias
🌵 cactus cacto deserto
🌸 blossom flor primavera
🌹 rose rosa flor
🌻 sunflower girassol flor
🍀 clover trevo sorte
🍁 maple folha outono
🌿 herb erva natural
🌍 earth terra mundo planeta global
🌎 americas mundo planeta
🌙 moon lua noite
⭐ star estrela favorito
🌟 glowing star brilho destaque
☀️ sun sol dia verao
🌤️ sun cloud tempo clima
☁️ cloud nuvem
🌧️ rain chuva
⛈️ storm tempestade crise
❄️ snow neve frio inverno
🌈 rainbow arco-iris diversidade
🔥 fire fogo quente urgente popular
💧 droplet gota agua
🌊 wave onda mar oceano
⚡ lightning raio energia rapido
🐶 dog cachorro pet animal
🐱 cat gato pet animal
🦊 fox raposa animal
🐻 bear urso animal
🐼 panda animal
🦁 lion leao lider
🐯 tiger tigre
🐸 frog sapo
🐵 monkey macaco
🐔 chicken galinha
🐧 penguin pinguim linux
🐦 bird passaro
🦉 owl coruja sabedoria
🦋 butterfly borboleta mudanca
🐝 bee abelha trabalho
🐞 ladybug joaninha bug
🐛 bug inseto lagarta erro
🐢 turtle tartaruga lento
🐍 snake cobra python
🐙 octopus polvo github
🐳 whale baleia docker
🐟 fish peixe
🦄 unicorn unicornio startup magia
🐉 dragon dragao
`,
  food: `
🍎 apple maca fruta
🍊 orange laranja fruta
🍋 lemon limao
🍌 banana fruta
🍉 watermelon melancia
🍇 grapes uvas
🍓 strawberry morango
🍒 cherry cereja
🥑 avocado abacate
🥕 carrot cenoura legume
🌽 corn milho
🍞 bread pao
🧀 cheese queijo
🍕 pizza comida
🍔 burger hamburguer lanche
🌮 taco comida mexicana
🍝 pasta macarrao massa
🍣 sushi japones
🍰 cake bolo sobremesa
🎂 birthday aniversario bolo
🍩 donut rosquinha doce
🍪 cookie biscoito
🍫 chocolate doce
🍿 popcorn pipoca cinema
☕ coffee cafe pausa
🍵 tea cha
🍺 beer cerveja happy hour
🍷 wine vinho
🥂 cheers brinde comemorar
🍽️ dinner jantar refeicao restaurante
`,
  activities: `
⚽ soccer futebol bola esporte
🏀 basketball basquete
🏈 football futebol americano
⚾ baseball beisebol
🎾 tennis tenis
🏐 volleyball volei
🏓 ping pong tenis de mesa
🥊 boxing boxe luta
🏃 running correr corrida
🚴 cycling bicicleta ciclismo
🏊 swimming natacao
🧘 yoga meditacao calma
🏋️ weight lifting academia treino
🏆 trophy trofeu vitoria campeao premio
🥇 gold medal medalha ouro primeiro
🥈 silver medal prata segundo
🥉 bronze medal bronze terceiro
🏅 medal medalha conquista
🎯 target alvo meta objetivo foco
🎮 video game jogo controle game
🕹️ joystick jogo arcade
🎲 dice dado sorte aleatorio
♟️ chess xadrez estrategia
🧩 puzzle quebra-cabeca peca integracao
🎨 art arte pintura design cores
🎭 theater teatro drama
🎬 clapper cinema filme video producao
🎤 microphone microfone cantar palestra podcast
🎧 headphones fone musica audio
🎵 music nota musica
🎸 guitar guitarra
🎹 piano teclado
🥁 drum bateria
🎉 party festa celebrar comemorar lancamento
🎊 confetti confete celebracao
🎁 gift presente brinde
🎈 balloon balao festa
🎓 graduation formatura educacao curso
`,
  travel: `
🚀 rocket foguete lancamento launch deploy startup
✈️ airplane aviao viagem voo
🚗 car carro veiculo
🚕 taxi taxi
🚌 bus onibus transporte
🚆 train trem
🚲 bicycle bicicleta
🛵 scooter moto entrega
🚚 truck caminhao entrega frete logistica
🚢 ship navio porto
⛵ sailboat veleiro
🚁 helicopter helicoptero
🛸 ufo disco voador
🗺️ map mapa
🧭 compass bussola direcao
📍 pin local localizacao lugar
🏠 house casa lar inicio
🏡 home casa jardim
🏢 office building escritorio empresa
🏭 factory fabrica industria
🏦 bank banco
🏥 hospital saude
🏫 school escola educacao
🏛️ classic building governo museu instituicao
🏰 castle castelo
⛪ church igreja
🏟️ stadium estadio evento
🗽 statue liberdade
🏖️ beach praia ferias
🏕️ camping acampamento
⛰️ mountain montanha desafio
🌋 volcano vulcao
🛣️ road estrada caminho roadmap
🚦 traffic light semaforo status
🚧 construction obra em construcao em andamento
⚓ anchor ancora
`,
  objects: `
💡 bulb lampada ideia insight
🔦 flashlight lanterna
🕯️ candle vela
📱 phone celular smartphone mobile app
💻 laptop notebook computador
🖥️ desktop computador monitor
⌨️ keyboard teclado
🖱️ mouse
🖨️ printer impressora
💾 floppy disquete salvar
💿 disc disco cd
📷 camera foto fotografia
📹 video camera filmadora
🎥 movie camera cinema
📺 tv televisao
📻 radio
☎️ telephone telefone ligacao
📞 phone call chamada contato
🔋 battery bateria energia
🔌 plug tomada integracao conector
🧲 magnet ima
🔧 wrench chave ferramenta manutencao
🔨 hammer martelo construir
🛠️ tools ferramentas configurar
⚙️ gear engrenagem configuracao processo
🔩 bolt parafuso
⚖️ balance balanca justica juridico
🔗 link corrente vinculo
🔒 lock cadeado seguro privado
🔓 unlock aberto desbloqueado
🔑 key chave senha acesso
🗝️ old key chave antiga
🛡️ shield escudo seguranca protecao
⚔️ swords espadas conflito batalha
🧪 test tube tubo de ensaio teste experimento
🔬 microscope microscopio pesquisa ciencia
🔭 telescope telescopio visao futuro
🧬 dna genetica biologia
💊 pill remedio medicamento saude
🩺 stethoscope estetoscopio medico
📦 package pacote caixa entrega produto
📫 mailbox caixa de correio
✉️ envelope carta email
📧 email e-mail
📨 incoming entrada mensagem
📤 outbox saida enviar
📥 inbox entrada receber
📝 memo nota anotacao escrever
✏️ pencil lapis editar
🖊️ pen caneta
🖍️ crayon giz
📌 pushpin alfinete fixar importante
📎 paperclip clipe anexo
✂️ scissors tesoura cortar
📁 folder pasta
📂 open folder pasta aberta
🗂️ dividers divisorias organizar
📄 page pagina documento
📃 document documento folha
📑 tabs abas marcadores
📊 bar chart grafico barras dados dashboard
📈 chart up crescimento alta subir
📉 chart down queda baixa descer
📋 clipboard prancheta lista tarefas
📅 calendar calendario data
📆 tear-off calendar calendario agenda
🗓️ spiral calendar calendario planejamento
⏰ alarm despertador alarme prazo
⏳ hourglass ampulheta tempo espera
⌛ hourglass done tempo esgotado
⏱️ stopwatch cronometro
🕐 clock relogio hora
📚 books livros estudo biblioteca
📖 open book livro leitura
📓 notebook caderno
📰 newspaper jornal noticia
🏷️ label etiqueta tag preco
🔖 bookmark marcador
💰 money bag dinheiro saco
💵 dollar dinheiro nota
💶 euro dinheiro
💳 credit card cartao credito pagamento
🪙 coin moeda
💎 gem diamante joia valor premium
🧾 receipt recibo nota fiscal
🛒 cart carrinho compras
🛍️ shopping sacolas compras
🎫 ticket ingresso bilhete
🔔 bell sino notificacao alerta
🔕 no bell sem notificacao silencio
📢 loudspeaker alto-falante anuncio
📣 megaphone megafone marketing
🔍 search lupa busca pesquisa
🔎 search right lupa investigar
🗑️ wastebasket lixeira excluir
🧹 broom vassoura limpeza
🧰 toolbox caixa de ferramentas
🪜 ladder escada etapas
🧱 brick tijolo base construcao
🪴 plant vaso planta
🛏️ bed cama descanso
🚪 door porta entrada saida
🪑 chair cadeira
🧸 teddy bear urso de pelucia brinquedo
🎀 ribbon laco
👓 glasses oculos leitura
🎒 backpack mochila escola viagem
👑 crown coroa rei lider premium
💼 briefcase maleta trabalho negocio
🧳 luggage mala viagem
☂️ umbrella guarda-chuva protecao
🤖 robot robo bot ia automacao
👾 alien invasor jogo
🛰️ satellite satelite
`,
  symbols: `
✅ check ok feito concluido sucesso
☑️ checkbox caixa marcada
✔️ check mark certo
❌ cross x erro errado cancelar
❎ cross box x
⚠️ warning aviso atencao alerta cuidado
⛔ no entry proibido bloqueado
🚫 prohibited proibido nao
❗ exclamation exclamacao importante
❓ question pergunta duvida
❕ white exclamation atencao
❔ white question duvida
‼️ double exclamation muito importante
⁉️ interrobang surpresa duvida
💯 hundred cem perfeito
🆕 new novo
🆗 ok
🆒 cool legal
🆓 free gratis
🔝 top topo
🔜 soon em breve
🔙 back voltar
♻️ recycle reciclar sustentavel
✨ sparkles brilho magia novo ia
💥 boom explosao impacto
💫 dizzy tontura estrela
💤 zzz sono dormir
💢 anger raiva
💨 dash rapido vento
🔴 red circle vermelho bola status
🟠 orange circle laranja
🟡 yellow circle amarelo
🟢 green circle verde ok online
🔵 blue circle azul
🟣 purple circle roxo
⚫ black circle preto
⚪ white circle branco
🟥 red square vermelho quadrado
🟧 orange square laranja
🟨 yellow square amarelo
🟩 green square verde
🟦 blue square azul
🟪 purple square roxo
⬛ black square preto
⬜ white square branco
🔺 red triangle triangulo cima
🔻 down triangle triangulo baixo
🔶 orange diamond losango
🔷 blue diamond losango
➡️ right arrow seta direita
⬅️ left arrow seta esquerda
⬆️ up arrow seta cima
⬇️ down arrow seta baixo
↗️ up right arrow seta diagonal
↘️ down right arrow seta diagonal
↔️ left right arrow seta horizontal
↕️ up down arrow seta vertical
🔄 refresh atualizar ciclo sincronizar
🔁 repeat repetir loop
🔀 shuffle aleatorio embaralhar
▶️ play tocar iniciar
⏸️ pause pausar
⏹️ stop parar
⏭️ next proximo
⏮️ previous anterior
➕ plus mais adicionar
➖ minus menos remover
✖️ multiply multiplicar
➗ divide dividir
🟰 equals igual
♾️ infinity infinito
💲 dollar sign cifrao preco
💱 exchange cambio
©️ copyright direitos
®️ registered registrado marca
™️ trademark marca
#️⃣ hash hashtag numero
*️⃣ asterisk asterisco
0️⃣ zero numero
1️⃣ one um numero primeiro
2️⃣ two dois numero segundo
3️⃣ three tres numero terceiro
4️⃣ four quatro numero
5️⃣ five cinco numero
6️⃣ six seis numero
7️⃣ seven sete numero
8️⃣ eight oito numero
9️⃣ nine nove numero
🔟 ten dez numero
🔤 abc letras alfabeto
🔢 numbers numeros
ℹ️ info informacao
🏁 checkered flag chegada fim final concluido
🚩 red flag bandeira vermelha alerta risco
🏳️ white flag bandeira branca
🏴 black flag bandeira preta
`,
};

/** The groups of the picker, in order: [group id, emojis with their search words]. */
export const EMOJI_GROUPS: [string, [emoji: string, words: string][]][] = Object.entries(RAW).map(([group, raw]) => [
  group,
  raw
    .trim()
    .split("\n")
    .map((line): [string, string] => {
      const i = line.indexOf(" ");
      return [line.slice(0, i), line.slice(i + 1).trim()];
    }),
]);
