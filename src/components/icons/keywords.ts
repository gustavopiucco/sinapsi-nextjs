/**
 * Search words of the glyphs (./glyphs), besides their own name (split at its capitals): synonyms in
 * English and Portuguese, so "banco de dados" or "money" find what they mean. One line per glyph:
 * its name, a colon, then the words. Glyphs without a line are found by their name only.
 */
const RAW = `
user: usuario pessoa person cliente customer perfil profile conta account
users: usuarios pessoas people grupo group equipe team time clientes
browser: navegador web site pagina page frontend
mobile: celular smartphone app aplicativo ios android telefone
desktop: computador computer monitor tela screen pc
sensor: sensor sinal signal iot radar
globe: mundo world internet web global planeta dns idioma language
signpost: placa direcao direction rota roteamento routing caminho decisao
zap: raio energia lightning rapido fast evento event trigger gatilho
balancer: balanceador load balancer distribuicao lb
gateway: gateway api portal entrada entry
firewall: firewall seguranca muro wall bloqueio
router: roteador rede network
switch: switch rede network comutador
vpn: vpn tunel tunnel rede privada private
wifi: wifi sem fio wireless rede internet sinal
server: servidor host maquina machine backend
vm: maquina virtual virtual machine instancia instance
container: container docker pod
helm: helm kubernetes leme deploy chart
lambda: lambda funcao function serverless
grid: grade grid modulo module generico generic aplicativo
cog: engrenagem configuracao settings config servico service ajuste
chip: chip processador cpu hardware
database: banco de dados database db sql tabela table dados data
memory: memoria ram cache
queue: fila queue mensagens messages
stream: stream fluxo eventos events kafka
disk: disco armazenamento storage hd ssd volume
bucket: bucket balde armazenamento storage objetos objects s3
search: busca pesquisa procurar search lupa encontrar
chart: grafico chart barras bars dashboard metricas metrics relatorio
branch: branch ramo git versao
repo: repositorio repository git codigo
workflow: fluxo workflow processo pipeline diagrama
wrench: ferramenta tool chave manutencao maintenance conserto fix
rocket: foguete lancamento launch deploy startup
package: pacote package caixa box entrega delivery produto
activity: atividade monitoramento monitoring pulso saude health
logs: logs registros records
bell: sino notificacao notification alerta aviso
key: chave senha password segredo secret acesso access auth
layers: camadas layers pilha stack niveis
plug: plugin tomada conector connector integracao integration
braces: chaves codigo code json objeto
fileCode: arquivo codigo source file script
flask: frasco teste experimento experiment laboratorio lab ciencia
bug: bug erro error inseto defeito
sparkles: brilho ia ai magia magic novo new destaque
shield: escudo seguranca security protecao protection
mail: email correio carta mensagem message envelope
card: cartao credito pagamento payment
cloud: nuvem cloud aws azure gcp
network: rede network conexoes
subnet: sub-rede subnet rede
pin: alfinete local localizacao location mapa lugar place marcador
building: predio empresa company escritorio office organizacao
frame: quadro moldura frame area grupo
note: nota anotacao lembrete post-it
code: codigo code programacao
text: texto letra fonte
lightbulb: lampada ideia idea insight criatividade
target: alvo meta objetivo goal foco
check: check ok certo concluido done feito sucesso
clock: relogio tempo time hora horario
terminal: terminal console linha de comando cli shell prompt
mcu: microcontrolador arduino embarcado embedded
pcb: placa circuito circuit eletronica
resistor: resistor eletronica componente
capacitor: capacitor eletronica
inductor: indutor bobina eletronica
diode: diodo eletronica
led: led luz light eletronica
transistor: transistor eletronica
battery: bateria energia carga pilha power
power: energia ligar desligar on off fonte
ground: terra aterramento eletronica
antenna: antena radio sinal transmissao
motor: motor eletronica rotacao
relay: rele eletronica
scope: osciloscopio medicao
megaphone: megafone anuncio marketing divulgacao comunicado
share: compartilhar share redes sociais social
ad: anuncio propaganda publicidade ads marketing
newsletter: newsletter boletim email marketing
layout: layout pagina design wireframe estrutura
funnel: funil filtro filter conversao vendas
userPlus: adicionar usuario cadastro signup novo cliente
award: premio medalha conquista
pen: caneta editar edit escrever escrita
calendar: calendario data agenda evento prazo
gauge: velocimetro medidor performance desempenho
star: estrela favorito destaque avaliacao
wallet: carteira dinheiro money pagamento
trendUp: alta crescimento subir aumento lucro
trendDown: queda baixa descer reducao prejuizo
cashflow: fluxo de caixa financas dinheiro
invoice: fatura nota fiscal cobranca conta
bank: banco financeiro instituicao
sprout: broto crescimento planta inicio
forecast: previsao projecao estimativa
percent: porcentagem percentual taxa desconto
coins: moedas dinheiro money finance financas
tag: etiqueta tag rotulo preco label
risk: risco perigo ameaca
dollar: dolar dinheiro preco custo money valor
book: livro documentacao docs manual leitura estudo
docEdit: documento editar escrever doc
tAccount: razonete contabilidade conta debito credito
scale: balanca equilibrio justica juridico lei legal
report: relatorio documento report
listTree: hierarquia arvore estrutura indice outline
inbox: entrada caixa recebido
outbox: saida enviado
receipt: recibo comprovante nota
taxDoc: imposto tributo fiscal
payroll: folha de pagamento salario rh
audit: auditoria revisao conferencia
checks: tarefas checklist lista concluidos
factory: fabrica industria producao
calendarCheck: agendado concluido entrega prazo
engine: motor engine nucleo core
loop: loop ciclo repeticao
ecs: ecs entidade componente sistema
entity: entidade objeto
scene: cena jogo game
sceneGraph: grafo de cena hierarquia
prefab: prefab modelo template
scroll: pergaminho script roteiro historia
eventBus: barramento eventos mensagens
fsm: maquina de estados estado state
inputs: entrada controle input teclado
jobs: tarefas jobs paralelo threads
memPool: memoria pool alocacao
save: salvar disquete gravar
profiler: profiler desempenho performance analise
renderPipe: pipeline renderizacao grafico
renderPass: passo renderizacao
cmdBuffer: comandos buffer gpu
gfxApi: api grafica vulkan opengl directx metal
shader: shader gpu grafico
computeShader: compute shader gpu
material: material textura superficie
camera: camera foto fotografia video
light: luz iluminacao lampada
shadow: sombra
gbuffer: buffer gpu
renderTarget: alvo renderizacao textura
postFx: efeitos pos processamento
rayTrace: ray tracing raio
culling: culling visibilidade
lod: nivel de detalhe
particles: particulas efeitos
skybox: ceu ambiente
upscale: upscale resolucao
cube: cubo 3d modelo objeto
mesh: malha 3d modelo
texture: textura imagem
sprite: sprite 2d imagem personagem
atlas: atlas texturas
tilemap: mapa blocos tiles
skeleton: esqueleto rig ossos
animClip: animacao clipe
font: fonte tipografia letra texto
level: nivel fase mapa
terrain: terreno paisagem
assetPipe: assets pipeline recursos
assetBundle: pacote assets
physics: fisica simulacao
collision: colisao
rigidBody: corpo rigido fisica
navmesh: navegacao malha
path: caminho rota trajeto
btree: arvore de comportamento ia
npc: npc personagem
animator: animador animacao
hud: hud interface tela
inventory: inventario itens mochila
quest: missao tarefa objetivo
dialogue: dialogo conversa fala
dice: dado sorte aleatorio jogo
speaker: alto-falante som audio volume
mixer: mixer audio som
spatial: audio espacial som 3d
music: musica nota som audio
waveform: onda audio som
netcode: rede multiplayer
gameServer: servidor jogo
matchmaking: partidas jogadores
lobby: sala lobby espera
relayNode: relay retransmissao
p2p: ponto a ponto peer
replication: replicacao copia
prediction: previsao
lagComp: compensacao latencia
rollback: reverter voltar
tick: tick ciclo atualizacao
snapshot: instantaneo captura
rpc: chamada remota
packet: pacote rede
antiCheat: trapaca seguranca
mic: microfone voz gravacao audio
console: console videogame
handheld: portatil videogame
vr: realidade virtual oculos
gamepad: controle joystick jogo game
store: loja comercio shop venda
iap: compra no app
leaderboard: ranking placar classificacao
liveOps: operacao ao vivo eventos
patch: atualizacao correcao update
crash: falha travamento erro
puzzle: quebra-cabeca peca encaixe integracao
home: casa inicio inicial home principal lar
heart: coracao amor love favorito saude curtir like
flag: bandeira marco milestone objetivo pais
phone: telefone ligacao chamada call contato
chat: conversa mensagem chat balao comentario suporte
send: enviar mandar envio
paperclip: clipe anexo attachment
video: video filmagem camera gravacao reuniao meeting
image: imagem foto picture galeria
film: filme cinema video
headphones: fones audio musica podcast suporte
play: tocar iniciar comecar start reproduzir
pause: pausar parar pausa
lock: cadeado bloqueado seguro privado fechado
unlock: desbloqueado aberto publico
eye: olho ver visualizar visivel visao
trash: lixo lixeira excluir apagar deletar remover
link: link url ligacao vinculo corrente
copy: copiar duplicar copia
bookmark: marcador favorito salvar
list: lista itens topicos
sliders: controles ajustes configuracoes filtros parametros
hash: hashtag numero tag canal
at: arroba email mencao
info: informacao info sobre detalhe
help: ajuda duvida pergunta question faq
alert: alerta aviso atencao warning perigo cuidado
close: fechar cancelar x erro remover
plus: mais adicionar novo add soma
minus: menos remover subtrair
arrowRight: seta direita proximo avancar
arrowLeft: seta esquerda voltar anterior
arrowUp: seta cima subir
arrowDown: seta baixo descer
refresh: atualizar recarregar sincronizar sync ciclo
download: baixar download
upload: enviar upload subir
folder: pasta diretorio arquivos
file: arquivo documento pagina
clipboard: prancheta tarefas checklist colar
printer: impressora imprimir
archive: arquivo caixa guardar historico
timer: cronometro temporizador tempo prazo
hourglass: ampulheta tempo espera prazo
pieChart: pizza grafico porcentagem proporcao
cart: carrinho compras ecommerce loja
gift: presente brinde bonus
briefcase: maleta trabalho negocio emprego carreira
graduation: formatura educacao escola universidade curso estudo
trophy: trofeu vitoria campeao conquista premio
crown: coroa rei lider premium vip
diamond: diamante joia premium valor
thumbsUp: joinha curtir like aprovado positivo
smile: sorriso feliz satisfacao emocao
brain: cerebro mente pensamento inteligencia mapa mental ideias
robot: robo bot ia ai automacao
truck: caminhao entrega frete logistica transporte
car: carro veiculo transporte
plane: aviao viagem voo
map: mapa geografia rota
compass: bussola direcao navegacao explorar
anchor: ancora porto estabilidade
umbrella: guarda-chuva protecao seguro chuva
sun: sol dia claro verao
moon: lua noite escuro
flame: fogo chama quente urgente
leaf: folha natureza ecologia sustentavel
tree: arvore natureza floresta
mountain: montanha paisagem desafio
droplet: gota agua liquido
palette: paleta cores arte design pintura
scissors: tesoura cortar recortar
magnet: ima atracao
atom: atomo ciencia fisica quimica
dna: dna genetica biologia
pill: remedio pilula medicamento saude
stethoscope: estetoscopio medico saude
medical: hospital saude medico cruz
coffee: cafe pausa intervalo
infinity: infinito ilimitado
`;

export const GLYPH_KEYWORDS: Record<string, string> = Object.fromEntries(
  RAW.trim()
    .split("\n")
    .map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);
