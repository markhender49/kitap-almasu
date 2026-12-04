const kk=localStorage.locale==='kk', t=(ru,kz)=>kk?kz:ru
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const $=s=>document.querySelector(s), main=$('main')
const labels={'/catalog':t('Каталог','Каталог'),'/exchanges':t('Мои обмены','Айырбастарым'),'/favorites':t('Избранное','Таңдаулылар'),'/publish':t('Добавить книгу','Кітап қосу'),'/guide':t('Как обменяться','Айырбас тәртібі'),'/account':t('Кабинет','Жеке кабинет')}
const link=(url,label)=>'<a href="'+url+'">'+esc(label)+'</a>'
const library=t('Вавилонская библиотека','Вавилон кітапханасы')
$('.brand').textContent=document.title=library

document.documentElement.lang=kk?'kk':'ru'
$('nav').innerHTML=Object.entries(labels).map(([url,l])=>link(url,l)).join('')
document.querySelector('nav a[href="'+location.pathname+'"]')?.setAttribute('aria-current','page')
$('#lang').textContent=kk?'Русский':'Қазақша'
$('#lang').onclick=()=>{localStorage.locale=kk?'ru':'kk';location.reload()}
const old={'#offers':'/exchanges','#catalog':'/catalog','#how':'/guide','#community':'/community'}
if(old[location.hash])location.replace(old[location.hash])
let savedFavorites=[]
try{savedFavorites=JSON.parse(localStorage.kitapWishes||'[]')}catch{}
let me=null, fav=new Set(Array.isArray(savedFavorites)?savedFavorites:[])
async function api(url,method='GET',body){
 const headers={},opts={method,headers}
 if(sessionStorage.token)headers.Authorization='Bearer '+sessionStorage.token
 if(body instanceof URLSearchParams)opts.body=body
 else if(body){headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
 let r
 try{r=await fetch(url,opts)}catch{throw Error(t('Нет связи с сервером. Проверьте подключение и запуск сайта.','Сервермен байланыс жоқ. Қосылымды тексеріңіз.'))}
 if(!r.ok){
  const payload=await r.json().catch(()=>({}))
  const fallback=({401:t('Неверный логин или пароль.','Логин немесе құпиясөз қате.'),403:t('Недостаточно прав.','Рұқсат жоқ.'),409:t('Действие недоступно.','Әрекет қолжетімсіз.'),422:t('Проверьте поля формы. Пароль должен содержать от 8 символов.','Өрістерді тексеріңіз. Құпиясөз кемінде 8 таңбадан тұруы керек.')})[r.status]||t('Не удалось выполнить запрос. Попробуйте ещё раз.','Сұрау орындалмады. Қайталап көріңіз.')
  const error=Error(!kk&&typeof payload.detail==='string'?payload.detail:fallback)
  error.status=r.status
  throw error
 }
 return r.json()
}
function notice(e){$('#notice').textContent=e.message;setTimeout(()=>$('#notice').textContent='',5000)}
window.addEventListener('unhandledrejection',e=>notice(e.reason))
const title=s=>'<h1>'+esc(s)+'</h1>'
const mapValues={'Қазақша':['Казахский','Қазақша'],'Русский':['Русский','Орысша'],'English':['Английский','Ағылшынша'],'Өте жақсы':['Отличное','Өте жақсы'],'Жақсы':['Хорошее','Жақсы'],'Қанағаттанарлық':['Удовлетворительное','Қанағаттанарлық'],'Классика':['Классика','Классика'],'Роман':['Роман','Роман'],'Повесть':['Повесть','Хикаят'],'Фэнтези':['Фэнтези','Фэнтези'],'Антиутопия':['Антиутопия','Антиутопия'],'Фантастика':['Фантастика','Фантастика'],'Қазақ әдебиеті':['Казахская литература','Қазақ әдебиеті'],'Тарихи роман':['Исторический роман','Тарихи роман'],'Естелік':['Мемуары','Естелік'],'Novel':['Роман','Роман'],'Classic':['Классика','Классика'],'Romance':['Любовный роман','Махаббат романы'],'Dystopia':['Антиутопия','Антиутопия']}
const local=v=>mapValues[v]?t(...mapValues[v]):v
const options=(values,selected)=>values.map(v=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(local(v))+'</option>').join('')
const cover=b=>'<div class="cover">'+(b.photo?'<img alt="'+esc(b.title)+'" src="'+esc(b.photo)+'">':'<span class="jacket hue-'+(b.id%4)+'"><small>'+esc(b.author)+'</small><b>'+esc(b.title)+'</b><i>❖</i></span>')+'</div>'
const cards=rows=>rows.length?'<div class="grid">'+rows.map(b=>'<section class="card"><a href="/books/'+b.id+'">'+cover(b)+'<div class="book-meta"><span>'+esc(local(b.genre))+'</span><span>'+esc(b.city)+'</span></div><h3>'+esc(b.title)+'</h3></a><p>'+esc(b.author)+'</p><div class="card-bottom"><small>'+esc(b.owner)+'</small><span class="rating">'+(b.owner_reviews?'★ '+Number(b.owner_rating).toFixed(1):t('Новый читатель','Жаңа оқырман'))+'</span></div></section>').join('')+'</div>':'<section class="empty"><h2>'+t('Здесь пока нет книг','Әзірге кітап жоқ')+'</h2><p>'+t('Измените фильтры или добавьте свой экземпляр.','Сүзгілерді өзгертіңіз немесе кітабыңызды қосыңыз.')+'</p>'+link('/publish',labels['/publish'])+'</section>'

const loginLink=()=>link('/account',t('Войти в аккаунт','Аккаунтқа кіру'))
function field(label,input){return '<label>'+esc(label)+input+'</label>'}
function form(html,submit){return '<form>'+html+'<button class="primary">'+esc(submit)+'</button></form>'}
function onForm(fn){$('form').onsubmit=async e=>{e.preventDefault();const btn=e.submitter||e.target.querySelector('button');if(btn.disabled)return;btn.disabled=true;try{await fn(Object.fromEntries(new FormData(e.target)))}catch(err){notice(err)}finally{btn.disabled=false}}}
async function account(){
 if(me){await editProfile();await accountDashboard();return}
 const reg=new URLSearchParams(location.search).has('register')
 main.innerHTML=title(reg?t('Регистрация','Тіркелу'):t('Вход','Кіру'))+form(field(t('Имя','Аты'),'<input name="name" autocomplete="username" minlength="2" maxlength="60" required>')+field(t('Пароль','Құпиясөз'),'<input type="password" name="password" autocomplete="'+(reg?'new-password':'current-password')+'" '+(reg?'minlength="8" maxlength="72"':'')+' required>')+(reg?field(t('Город','Қала'),citySelect()):''),reg?t('Зарегистрироваться','Тіркелу'):t('Войти','Кіру'))+link(reg?'/account':'/account?register',reg?t('У меня есть аккаунт','Аккаунтым бар'):t('Создать аккаунт','Аккаунт ашу'))
 onForm(async d=>{if(reg){const created=await api('/api/register','POST',d);sessionStorage.token=created.access_token}else{sessionStorage.token=(await api('/api/token','POST',new URLSearchParams({username:d.name,password:d.password}))).access_token}location.href='/catalog'})
}
const cities='Алматы Астана Шымкент Қарағанды Ақтөбе Тараз Павлодар Өскемен Семей Атырау Ақтау Қостанай Қызылорда Орал Түркістан Петропавл Көкшетау Талдықорған'.split(' ')
function citySelect(value){return '<select required name="city"><option value="">'+t('Выберите город','Қаланы таңдаңыз')+'</option>'+options(cities,value)+'</select>'}
async function publish(){
 if(!me){main.innerHTML=title(labels['/publish'])+loginLink();return}
 const id=new URLSearchParams(location.search).get('edit'),b=id?await api('/api/books/'+Number(id)):{},genres=await api('/api/categories')
 const names={title:t('Название','Атауы'),author:t('Автор','Авторы'),city:t('Город','Қала')}
 main.innerHTML=title(id?t('Редактировать книгу','Кітапты өңдеу'):labels['/publish'])+form(Object.entries(names).map(([k,l])=>field(l,k==='city'?citySelect(b.city):'<input required name="'+k+'" value="'+esc(b[k])+'">')).join('')+
 [['genre',t('Жанр','Жанр'),genres],['condition',t('Состояние','Күйі'),['Жақсы','Өте жақсы','Қанағаттанарлық']],['language',t('Язык книги','Кітап тілі'),['Қазақша','Русский','English']]].map(([k,l,vs])=>field(l,'<select name="'+k+'">'+options(vs,b[k])+'</select>')).join('')+
 field(t('Описание экземпляра','Дананың сипаттамасы'),'<textarea name="description">'+esc(b.description)+'</textarea>')+field(t('Какие книги хотите взамен? По одному названию в строке','Қандай кітаптарға айырбастайсыз? Әр атауды жеке жолға жазыңыз'),'<textarea name="wanted">'+esc((b.wanted||[]).join('\n'))+'</textarea>')+field(t('Фото вашего экземпляра · до 5 МБ','Кітаптың фотосы · 5 МБ дейін'),'<input type="file" accept="image/jpeg,image/png,image/webp" id="photo">'),t('Сохранить','Сақтау'))
 if(b.photo)$('form').insertAdjacentHTML('beforeend','<p class="muted">'+t('Текущее фото сохранится. Выберите файл, чтобы заменить его.','Ағымдағы фото сақталады. Оны ауыстыру үшін файл таңдаңыз.')+'</p><img style="max-height:160px;max-width:100%" src="'+esc(b.photo)+'" alt="'+esc(b.title)+'">')
 onForm(async d=>{d.wanted=[...new Set(d.wanted.split('\n').map(v=>v.trim()).filter(Boolean))];const f=$('#photo').files[0];if(f){if(f.size>5*1000*1000)throw Error(t('Фото больше 5 МБ','Фото 5 МБ-тан үлкен'));d.photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(f)})}const saved=await api('/api/books'+(id?'/'+Number(id):''),id?'PUT':'POST',d);location.href='/books/'+saved.id})
}
async function detail(){
 const b=await api('/api/books/'+Number(location.pathname.split('/')[2]))
 main.innerHTML=link('/catalog',labels['/catalog'])+'<div class="detail">'+cover(b)+'<section>'+title(b.title)+'<h2>'+esc(b.author)+'</h2><p>'+[b.genre,b.language,b.condition].map(x=>esc(local(x))).join(' · ')+'</p><p>'+esc(b.description)+'</p><p>'+esc(b.owner)+' · '+esc(b.city)+' · '+(b.owner_reviews?'★ '+Number(b.owner_rating).toFixed(1)+' ('+b.owner_reviews+')':t('Без оценок','Бағасы жоқ'))+'</p><h3>'+t('Владелец ищет','Иесі іздейтін кітаптар')+'</h3><p>'+esc(b.wanted.join(', ')||t('Рассмотрит ваши предложения','Ұсыныстарды қарастырады'))+'</p><button id="fav"></button></section></div>'
 function favLabel(){$('#fav').textContent=fav.has(b.id)?t('Удалить из избранного','Таңдаулылардан алып тастау'):labels['/favorites']+' +'}
 favLabel();$('#fav').onclick=()=>{fav.has(b.id)?fav.delete(b.id):fav.add(b.id);localStorage.kitapWishes=JSON.stringify([...fav]);favLabel()}
 if(me&&(me.role==='admin'||me.name===b.owner)&&b.status==='available')main.insertAdjacentHTML('beforeend','<p>'+link('/publish?edit='+b.id,t('Редактировать','Өңдеу'))+' <button id="del">'+t('Удалить','Жою')+'</button></p>')
 if($('#del'))$('#del').onclick=async()=>{if(confirm(t('Удалить книгу?','Кітапты жою керек пе?'))){await api('/api/books/'+b.id,'DELETE');location.href='/catalog'}}
 if(!me){main.insertAdjacentHTML('beforeend',loginLink());return}
 if(b.owner===me.name||b.status!=='available')return
 main.insertAdjacentHTML('beforeend',form(field(t('Что предложите взамен? Можно несколько названий','Орнына қандай кітаптар ұсынасыз? Бірнеше атау жазуға болады'),'<textarea name="offer" maxlength="180" required>'+esc(b.wanted[0]||'')+'</textarea>')+field(t('Сообщение','Хабарлама'),'<textarea name="message" maxlength="500"></textarea>'),t('Предложить обмен','Айырбас ұсыну')))
 $('form').insertAdjacentHTML('afterbegin','<p class="muted">'+t('Предложение действует 7 дней. Если ответа не будет, книга вернётся в каталог.','Ұсыныс 7 күн жарамды. Жауап болмаса, кітап каталогқа қайтарылады.')+'</p>')
 onForm(async d=>{await api('/api/books/'+b.id+'/requests','POST',d);location.href='/exchanges'})
}
async function exchanges(){
 main.innerHTML=title(labels['/exchanges'])
 if(!me){main.insertAdjacentHTML('beforeend',loginLink());return}
 const rows=await api('/api/requests')
 const books=await api('/api/my-listings')
 main.insertAdjacentHTML('beforeend','<section class="mybooks"><h2>'+t('Мои объявления','Менің хабарландыруларым')+'</h2>'+ (books.length?books.map(b=>'<p>'+link('/books/'+b.id,b.title)+' <small>'+({available:t('В каталоге','Каталогта'),pending:t('В обмене','Айырбас жүріп жатыр'),traded:t('Получена','Алынды')})[b.status]+'</small></p>').join(''):link('/publish',labels['/publish']))+'</section><h2>'+t('Заявки','Өтінімдер')+'</h2>')
 for(const o of rows){
 const owner=o.owner===me.name
 const status={expired:t('Срок истёк','Мерзімі аяқталды'),pending:t('Ожидает ответа','Жауап күтілуде'),accepted:t('Передача книг','Кітапты табыстау'),completed:t('Завершён','Аяқталды'),rejected:t('Отклонено','Қабылданбады')}[o.status]
 const receipt=(name,ok)=>'<li>'+esc(name)+' · '+(ok?t('получение подтверждено','алғанын растады'):t('ожидается подтверждение','растау күтілуде'))+'</li>'
 main.insertAdjacentHTML('beforeend','<article class="deal"><header><strong>'+ (owner?t('Входящая заявка','Кіріс өтінім'):t('Исходящая заявка','Шығыс өтінім'))+'</strong><span>'+status+'</span></header><div class="pair"><div><small>'+esc(o.requester)+'</small><h3>'+esc(o.offer)+'</h3></div><b>⇄</b><div><small>'+esc(o.owner)+'</small><h3>'+esc(o.book_title)+'</h3></div></div>'+(o.message?'<blockquote>'+esc(o.message)+'</blockquote>':'')+(['accepted','completed'].includes(o.status)?'<ul>'+receipt(o.owner,o.owner_ok)+receipt(o.requester,o.sender_ok)+'</ul>':'')+(o.status==='accepted'&&!(owner?o.owner_ok:o.sender_ok)?'<button class="primary" data-confirm="'+o.id+'">'+t('Я получил(а) книгу','Кітапты алдым')+'</button>':'')+(owner&&o.status==='pending'?['accepted','rejected'].map((s,i)=>'<button data-id="'+o.id+'" data-state="'+s+'">'+[t('Принять','Қабылдау'),t('Отклонить','Бас тарту')][i]+'</button>').join(' '):'')+'<div class="actions">'+link('/exchanges/'+o.id,t('Переписка и помощь','Хат алмасу және көмек'))+'</div>'+(o.status==='completed'?reviewForm(o.id):'')+'</article>')
 }
 if(!rows.length)main.insertAdjacentHTML('beforeend','<p>'+t('Пока нет заявок','Әзірге өтінім жоқ')+'</p>')
 main.onclick=async e=>{
  const button=e.target.closest('button[data-confirm],button[data-state]')
  if(!button||button.disabled)return
  button.disabled=true
  try{
   if(button.dataset.confirm)await api('/api/requests/'+button.dataset.confirm+'/confirm','POST')
   else await api('/api/requests/'+button.dataset.id+'?status='+button.dataset.state,'PATCH')
   await exchanges();await showMatches()
  }catch(error){notice(error);button.disabled=false}
 }
}
async function catalog(){
 const p=new URLSearchParams(location.search),page=Math.max(1,Number(p.get('page'))||1),genres=await api('/api/categories')
 main.innerHTML=title(labels['/catalog'])+'<form class="bar" action="/catalog"><input name="q" aria-label="'+t('Поиск','Іздеу')+'" placeholder="'+t('Название или автор','Атауы немесе авторы')+'" value="'+esc(p.get('q'))+'">'+[['city',t('Все города','Барлық қала'),'Алматы Астана Шымкент Қарағанды Ақтөбе Тараз Павлодар Өскемен Семей Атырау Ақтау Қостанай Қызылорда Орал Түркістан Петропавл Көкшетау Талдықорған'.split(' ')],['genre',t('Все жанры','Барлық жанр'),genres],['language',t('Все языки','Барлық тіл'),['Русский','Қазақша','English']]].map(([k,l,v])=>'<select aria-label="'+l+'" name="'+k+'"><option value="">'+l+'</option>'+options(v,p.get(k))+'</select>').join('')+'<button>'+t('Найти','Іздеу')+'</button></form>'
 p.set('page',page);p.set('limit',12)
 const [rows,summary]=await Promise.all([api('/api/books?'+p),api('/api/catalog-summary?'+p)])
 const pageLink=(n,label)=>{const q=new URLSearchParams(p);q.set('page',n);return link('/catalog?'+q,label)}
 main.insertAdjacentHTML('beforeend','<p class="result-count">'+t('Найдено книг','Табылған кітаптар')+' · '+summary.total+'</p>'+cards(rows)+'<div class="bar">'+(page>1?pageLink(page-1,t('Назад','Артқа')):'')+' '+page+' '+(page*12<summary.total?pageLink(page+1,t('Далее','Келесі')):'')+'</div>')
}
async function community(){
 const geo=await (await fetch('/static/kazakhstan.json')).json()
 const xy=([lon,lat])=>[(lon-46)*19,(56-lat)*30]
 const points=geo.features[0].geometry.coordinates[0].map(c=>xy(c).join(',')).join(' ')
 const stats=await api('/api/community')
 main.insertAdjacentHTML('beforeend','<section id=community><h2>'+t('Читатели Казахстана','Қазақстан оқырмандары')+'</h2><p>'+t('Профили читателей','Оқырман профильдері')+' · '+stats.readers+' &emsp; '+t('Города','Қалалар')+' · '+Object.keys(stats.cities).length+' &emsp; '+t('Доступные книги','Қолжетімді кітаптар')+' · '+stats.books+'</p>'+'<svg class="map" viewBox="-15 0 850 490" role="img" aria-label="'+t('Карта Казахстана','Қазақстан картасы')+'"><polygon points="'+points+'" fill="#dce7d8" stroke="#526f58"/>'+[['Алматы',76.9,43.24],['Астана',71.43,51.17],['Шымкент',69.59,42.32],['Ақтау',51.15,43.65],['Ақтөбе',57.17,50.28],['Семей',80.23,50.41]].map(([n,x,y])=>{const [cx,cy]=xy([x,y]);return '<a href="/catalog?city='+encodeURIComponent(n)+'"><circle cx="'+cx+'" cy="'+cy+'" r="5"/><text x="'+(cx+8)+'" y="'+cy+'">'+n+'</text></a>'}).join('')+'</svg><p>'+Object.entries(stats.cities).map(([city,n])=>link('/catalog?city='+encodeURIComponent(city),city+' · '+n)).join('　')+'</p><small>Natural Earth · world.geo.json</small></section>')
}
async function start(){
 if(sessionStorage.token){try{me=await api('/api/me')}catch(error){if(error.status===401)delete sessionStorage.token;else throw error}}
 if(me?.role==='admin')$('nav').insertAdjacentHTML('beforeend',link('/admin',t('Управление','Басқару')))
 document.querySelector('nav a[href="'+location.pathname+'"]')?.setAttribute('aria-current','page')
 if(me){await notificationBadge();setInterval(()=>notificationBadge().catch(()=>{}),30000)}
 const path=location.pathname
 if(path.startsWith('/exchanges/')){await exchangeRoom();return}
 if(path==='/notifications'){await notificationsPage();return}
 if(path==='/community'){location.replace('/#community');return}
 if(path.startsWith('/books/')){await detail();await readerReviews();await passport();return}
 if(path==='/favorites'){main.innerHTML=title(labels[path]);const rows=await Promise.all([...fav].map(id=>api('/api/books/'+id).catch(()=>null)));main.insertAdjacentHTML('beforeend',cards(rows.filter(Boolean))+(rows.some(Boolean)?'':t('Сохраните книгу на её странице','Кітапты өз бетінен сақтаңыз')));return}
 const handler={'/account':account,'/publish':publish,'/exchanges':exchanges,'/catalog':catalog,'/admin':adminPanel}[path]
 if(handler){await handler();if(path==='/exchanges'&&me)await showMatches();return}
 if(path==='/guide'){guide();return}
 main.innerHTML='<section class="hero"><div class="hero-copy"><p class="eyebrow">'+t('Книжное сообщество Казахстана','Қазақстанның кітап қауымдастығы')+'</p><h1>'+t('У каждой книги<br>есть продолжение.','Әр кітаптың<br>жалғасы бар.')+'</h1><p>'+t('Отпустите прочитанную историю — и найдите ту, которую давно искали. Обменивайтесь книгами с читателями рядом.','Оқылған кітапты бөлісіп, көптен іздеген шығармаңызды табыңыз. Жақын маңдағы оқырмандармен кітап алмасыңыз.')+'</p><div class="actions"><a class="btn" href="/catalog">'+t('Найти книгу','Кітап іздеу')+'</a>'+link('/publish',t('Добавить свою','Өз кітабымды қосу'))+'</div></div><div class="hero-photo" role="img" aria-label="'+t('Книги сообщества','Қауымдастық кітаптары')+'"><div class="hero-books"></div><span class="hero-sticker">'+t('Новая история начинается с обмена','Жаңа оқиға айырбастан басталады')+'</span></div></section><section class="intro-row"><h2>'+t('Прочитано вами.<br>Открыто для других.','Сіз оқыдыңыз.<br>Өзгелерге ұсыныңыз.')+'</h2><p>'+t('Выберите экземпляр, предложите обмен и подтвердите получение вместе с владельцем. Отзывы и паспорт книги помогут узнать её историю.','Дананы таңдап, айырбас ұсынып, иесімен бірге алғаныңызды растаңыз. Пікірлер мен кітап паспорты оның тарихын көрсетеді.')+'</p></section><div class="section-heading"><h2>'+t('На полке сообщества','Қауымдастық сөресінде')+'</h2>'+link('/catalog',t('Весь каталог','Барлық кітаптар'))+'</div>'+cards(await api('/api/books?limit=4'))
 const featured=await api('/api/books?limit=3');if($('.hero-books'))$('.hero-books').innerHTML=featured.map(cover).join('')
 await community();if(location.hash==='#community')document.getElementById('community').scrollIntoView()
}
async function showMatches(){
 const pairs=await api('/api/matches')
 main.insertAdjacentHTML('beforeend','<section class="matches"><h2>'+t('Взаимные совпадения','Өзара сәйкестіктер')+'</h2>'+ (pairs.length?pairs.map(({give,get})=>'<article>'+link('/books/'+give.id,give.title)+' ⇄ '+link('/books/'+get.id,get.title)+'<p>'+esc(get.owner)+' · '+esc(get.city)+'</p><button class="primary" data-give="'+give.id+'" data-get="'+get.id+'">'+t('Предложить этот обмен','Осы айырбасты ұсыну')+'</button></article>').join(''):'<p>'+t('Добавьте в объявление названия желаемых книг. Здесь появятся читатели из вашего города, которые ищут вашу книгу и предлагают одну из нужных вам.','Хабарландыруға іздеген кітаптарыңыздың атауын енгізіңіз. Өз қалаңыздан өзара сәйкес ұсыныстар осы жерде көрсетіледі.')+'</p>')+'</section>')
 for(const button of main.querySelectorAll('[data-give]'))button.onclick=async()=>{
   await api('/api/books/'+button.dataset.get+'/requests','POST',{offered_id:Number(button.dataset.give),offer:pairs.find(p=>p.give.id===Number(button.dataset.give)).give.title})
   await exchanges();await showMatches()
 }
}
async function passport(){
 const id=Number(location.pathname.split('/')[2]),events=await api('/api/books/'+id+'/journey')
 main.insertAdjacentHTML('beforeend','<section id="passport"><h2>'+t('Паспорт экземпляра','Кітап данасының паспорты')+' <span class="serial">№ '+id+'</span>'+'</h2><img width="126" height="126" src="/api/books/'+id+'/qr" alt="QR"><p>'+t('QR-код ведёт к истории этого экземпляра.','QR-код осы дананың тарихын ашады.')+'</p>'+ (events.length?events.map(e=>'<p>'+esc(e.date)+' · '+esc(e.from)+' → '+esc(e.to)+'</p>').join(''):t('Подтверждённых передач пока нет.','Әзірге расталған табыстаулар жоқ.'))+'</section>')
 if(events.length&&me){const b=await api('/api/books/'+id);if(b.status==='traded'&&b.owner===me.name){$('#passport').insertAdjacentHTML('beforeend','<button id="relist">'+t('Вернуть в каталог','Каталогқа қайтару')+'</button>');$('#relist').onclick=async()=>{await api('/api/books/'+id+'/relist','POST');location.reload()}}}
 if(location.hash==='#passport')$('#passport').scrollIntoView()
}
function reviewForm(id){
 return '<details><summary>'+t('Оставить отзыв','Пікір қалдыру')+'</summary><form data-review="'+id+'"><label>'+t('Оценка','Баға')+'<select name="stars">'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' ★</option>').join('')+'</select></label><textarea name="comment" required minlength="2" maxlength="600"></textarea><button>'+t('Сохранить отзыв','Пікірді сақтау')+'</button></form></details>'
}
main.addEventListener('submit',async e=>{
 if(!e.target.dataset.review)return
 e.preventDefault()
 const d=Object.fromEntries(new FormData(e.target))
 await api('/api/requests/'+e.target.dataset.review+'/review','PUT',d)
 notice(new Error(t('Отзыв сохранён','Пікір сақталды')))
})
async function readerReviews(){
 const id=Number(location.pathname.split('/')[2]),b=await api('/api/books/'+id)
 const [p,rows]=await Promise.all([api('/api/profile/'+encodeURIComponent(b.owner)),api('/api/reviews/'+encodeURIComponent(b.owner))])
 const panel=$('.detail section')
 panel.insertAdjacentHTML('beforeend','<p>'+link('#reviews',t('Читать отзывы о владельце','Иесі туралы пікірлерді оқу')+' · '+p.display)+'</p>')
 main.insertAdjacentHTML('beforeend','<section id="reviews"><h2>'+t('Отзывы о читателе','Оқырман туралы пікірлер')+' · '+esc(p.display)+'</h2>'+(rows.length?rows.map(r=>'<article><strong>'+esc(r.author)+' · '+r.stars+' ★</strong><p>'+esc(r.comment)+'</p></article>').join(''):t('Письменных отзывов пока нет. Партнёры могут оставить отзыв после завершения обмена.','Жазбаша пікірлер әзірге жоқ. Айырбас аяқталған соң қатысушылар пікір қалдыра алады.'))+'</section>')
}
async function editProfile(){
 const p=await api('/api/profile/'+encodeURIComponent(me.name))
 main.innerHTML=title(labels['/account'])+'<a class="btn" href="/docs">'+t('API-центр · Открыть Swagger','API орталығы · Swagger ашу')+'</a><section class="profile">'+(p.avatar?'<img class="portrait" src="'+esc(p.avatar)+'">':'<b class="portrait">'+esc(p.display[0])+'</b>')+'<div><h2>'+esc(p.display)+'</h2><p>'+t('Логин','Логин')+' · '+esc(me.name)+' · '+(me.role==='admin'?t('Администратор','Әкімші'):t('Читатель','Оқырман'))+'</p>'+link('/exchanges',labels['/exchanges'])+' · '+link('/favorites',labels['/favorites'])+'</div></section>'+form(field(t('Отображаемое имя','Көрсетілетін аты'),'<input name="display" required maxlength="60" value="'+esc(p.display)+'">')+field(t('Фото профиля · до 5 МБ','Профиль фотосы · 5 МБ дейін'),'<input id="avatar" type="file" accept="image/jpeg,image/png,image/webp">'),t('Сохранить профиль','Профильді сақтау'))+'<p><button id="out">'+t('Выйти','Шығу')+'</button></p>'
 $('#out').onclick=()=>{delete sessionStorage.token;location.reload()}
 onForm(async d=>{const f=$('#avatar').files[0];if(f){if(f.size>5000000)throw Error(t('Фото больше 5 МБ','Фото 5 МБ-тан үлкен'));d.photo=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(f)})}await api('/api/profile','PUT',d);await editProfile();await accountDashboard()})
}

async function accountDashboard(){
 const [books,deals]=await Promise.all([api('/api/my-listings'),api('/api/requests')])
 const metrics=[[books.length,t('книг на полке','сөредегі кітап')],[deals.filter(d=>d.status==='accepted').length,t('обменов в процессе','жүріп жатқан айырбас')],[deals.filter(d=>d.status==='completed').length,t('завершённых обменов','аяқталған айырбас')]]
 main.insertAdjacentHTML('beforeend','<section class="account-shelf"><div class="metrics">'+metrics.map(([n,label])=>'<div><strong>'+n+'</strong><span>'+label+'</span></div>').join('')+'</div><div class="section-heading"><h2>'+t('Моя книжная полка','Менің кітап сөрелерім')+'</h2>'+link('/publish',labels['/publish'])+'</div>'+cards(books)+'</section>')
 if(me.role==='admin')main.insertAdjacentHTML('beforeend','<a class="btn" href="/admin">'+t('Управление библиотекой','Кітапхананы басқару')+'</a>')
}
async function adminPanel(){
 main.innerHTML=title(t('Управление библиотекой','Кітапхананы басқару'))
 if(!me||me.role!=='admin'){main.insertAdjacentHTML('beforeend','<p>'+t('Этот раздел доступен администратору.','Бұл бөлім әкімшіге қолжетімді.')+'</p>'+loginLink());return}
 const [data,genres]=await Promise.all([api('/api/admin/overview'),api('/api/categories')])
 main.insertAdjacentHTML('beforeend','<div class="metrics">'+[[data.books,t('книг','кітап')],[data.readers.length,t('читателей','оқырман')],[data.completed,t('завершённых обменов','аяқталған айырбас')]].map(([n,s])=>'<div><strong>'+n+'</strong><span>'+s+'</span></div>').join('')+'</div><section class="panel"><h2>'+t('Жанры каталога','Каталог жанрлары')+'</h2>'+form(field(t('Название нового жанра','Жаңа жанр атауы'),'<input name="name" required maxlength="50">'),t('Добавить жанр','Жанр қосу'))+'<div class="genre-list">'+genres.map(g=>'<div><span>'+esc(g)+'</span><button data-rename="'+esc(g)+'">'+t('Переименовать','Атауын өзгерту')+'</button><button data-remove="'+esc(g)+'">'+t('Удалить','Жою')+'</button></div>').join('')+'</div></section><section class="panel"><h2>'+t('Читатели','Оқырмандар')+'</h2><div class="table-scroll"><table><thead><tr><th>'+t('Имя','Аты')+'</th><th>'+t('Город','Қала')+'</th><th>'+t('Роль','Рөл')+'</th><th>'+t('Рейтинг','Рейтинг')+'</th></tr></thead><tbody>'+data.readers.map(u=>'<tr><td>'+esc(u.name)+'</td><td>'+esc(u.city)+'</td><td>'+esc(u.role==='admin'?t('Администратор','Әкімші'):u.role==='demo'?t('Демо-профиль','Демо-профиль'):t('Читатель','Оқырман'))+'</td><td>'+(u.reviews?'★ '+u.rating.toFixed(1):'—')+'</td></tr>').join('')+'</tbody></table></div></section>')
 onForm(async data=>{await api('/api/categories','POST',data);await adminPanel()})
 for(const button of main.querySelectorAll('[data-rename]'))button.onclick=async()=>{const name=prompt(t('Новое название','Жаңа атау'),button.dataset.rename);if(name?.trim()){try{await api('/api/categories/'+encodeURIComponent(button.dataset.rename),'PUT',{name:name.trim()});await adminPanel()}catch(e){notice(e)}}}
 for(const button of main.querySelectorAll('[data-remove]'))button.onclick=async()=>{if(confirm(t('Удалить жанр?','Жанр жойылсын ба?'))){try{await api('/api/categories/'+encodeURIComponent(button.dataset.remove),'DELETE');await adminPanel()}catch(e){notice(e)}}}
 await adminExchanges()
 await moderationPanel()
}


let exchangeRefreshTimer
async function adminExchanges(){
 clearTimeout(exchangeRefreshTimer)
 let panel=$('#live-exchanges')
 if(!panel){
  panel=document.createElement('section')
  panel.id='live-exchanges'
  panel.className='panel'
  main.insertBefore(panel,main.querySelector('.panel'))
 }
 try{
  const rows=await api('/api/admin/exchanges')
  const state={pending:t('Ожидает ответа','Жауап күтілуде'),accepted:t('Передача книг','Кітапты табыстау')}
  const receipt=ok=>ok?t('Получение подтверждено','Алғанын растады'):t('Ожидает подтверждения','Растау күтілуде')
  panel.innerHTML='<div class="section-heading"><h2>'+t('Текущие обмены','Ағымдағы айырбастар')+'</h2><button id="refresh-exchanges">'+t('Обновить','Жаңарту')+'</button></div><p class="result-count">'+t('Обновляется каждые 15 секунд','Әр 15 секунд сайын жаңартылады')+' · '+rows.length+'</p>'+
   (rows.length?rows.map(o=>'<article class="deal"><header><strong>№ '+o.id+'</strong><span>'+state[o.status]+'</span></header><div class="pair"><div><small>'+esc(o.requester)+'</small><h3>'+esc(o.offer)+'</h3></div><b>⇄</b><div><small>'+esc(o.owner)+'</small><h3>'+link('/books/'+o.book_id,o.book_title)+'</h3></div></div>'+(o.status==='accepted'?'<ul><li>'+esc(o.requester)+' · '+receipt(o.sender_ok)+'</li><li>'+esc(o.owner)+' · '+receipt(o.owner_ok)+'</li></ul>':'')+'<p>'+link('/exchanges/'+o.id,t('Открыть переписку и споры','Хаттар мен дауларды ашу'))+'</p><details><summary>'+t('Вмешательство администратора','Әкімшінің араласуы')+'</summary><form data-cancel-exchange="'+o.id+'"><label>'+t('Причина отмены','Бас тарту себебі')+'<textarea name="reason" required minlength="3" maxlength="500"></textarea></label><button type="submit">'+t('Отменить обмен и освободить книги','Айырбастан бас тартып, кітаптарды босату')+'</button></form></details></article>').join(''):'<p>'+t('Сейчас нет активных обменов.','Қазір белсенді айырбас жоқ.')+'</p>')
  $('#refresh-exchanges').onclick=()=>adminExchanges()
  for(const form of panel.querySelectorAll('[data-cancel-exchange]'))form.onsubmit=async event=>{
   event.preventDefault()
   clearTimeout(exchangeRefreshTimer)
   const button=event.submitter
   if(button.disabled)return
   const reason=form.elements.reason.value.trim()
   if(reason.length<3){notice(Error(t('Укажите причину отмены','Бас тарту себебін көрсетіңіз')));return}
   if(!confirm(t('Отменить обмен? Книги снова станут доступны в каталоге.','Айырбастан бас тартылсын ба? Кітаптар каталогқа қайтарылады.')))return
   button.disabled=true
   try{
    await api('/api/admin/exchanges/'+form.dataset.cancelExchange+'/cancel','POST',{reason})
    await adminExchanges()
    notice(Error(t('Обмен отменён. Причина сохранена в истории участников.','Айырбастан бас тартылды. Себеп қатысушылардың тарихында сақталды.')))
   }catch(error){notice(error);button.disabled=false}
  }
  panel.oninput=()=>clearTimeout(exchangeRefreshTimer)
  panel.ontoggle=event=>{if(event.target.open)clearTimeout(exchangeRefreshTimer)}

 }catch(error){
  panel.innerHTML='<h2>'+t('Текущие обмены','Ағымдағы айырбастар')+'</h2><p>'+esc(error.message)+'</p>'
 }
 if(location.pathname==='/admin'&&panel.isConnected)exchangeRefreshTimer=setTimeout(()=>{if(!panel.querySelector('details[open]'))adminExchanges()},15000)
}

function guide(){
 main.innerHTML=title(labels['/guide'])+'<img class="guidephoto" src="/static/guide-books.jpg" alt="'+t('Книги на полке','Сөредегі кітаптар')+'"><ol class="steps">'+[
 [labels['/publish'],t('Выберите город, загрузите фото своего экземпляра и опишите пометки или повреждения. Укажите желаемые книги по одной на строку.','Қаланы таңдап, кітабыңыздың фотосын жүктеңіз. Белгілер мен ақауларын сипаттап, қалаған атауларды жеке жолдарға жазыңыз.'),'/publish'],
 [labels['/catalog'],t('Откройте карточку и прочитайте отзывы о владельце. В поле предложения укажите свою книгу. В сообщении спросите о состоянии или предложите место встречи. Отправьте заявку — её увидит владелец.','Кітап бетін ашып, иесі туралы пікірлерді оқыңыз. Өз кітабыңызды ұсыныңыз. Хабарламада күйін сұраңыз немесе кездесу орнын көрсетіңіз. Өтінімді кітап иесі көреді.'),'/catalog'],
 [labels['/exchanges'],t('Во входящей заявке проверьте обе книги и сообщение. Примите или отклоните предложение. Для взаимного совпадения обе книги резервируются вместе.','Кіріс өтінімдегі екі кітап пен хабарламаны тексеріңіз. Ұсынысты қабылдаңыз немесе одан бас тартыңыз. Өзара сәйкестікте екі кітап қатар сақталады.'),'/exchanges'],
 [t('Обсудите встречу','Кездесуді талқылаңыз'),t('Откройте «Переписка и помощь» в своей заявке. Здесь можно обсудить состояние книги, время и место встречи. Новые сообщения появятся в уведомлениях. На ответ по предложению даётся 7 дней.','Өтінімдегі «Хат алмасу және көмек» бөлімін ашыңыз. Кітаптың күйін, кездесу уақыты мен орнын келісіңіз. Жаңа хаттар хабарландыруларда көрсетіледі. Ұсынысқа жауап беру мерзімі — 7 күн.'),'/exchanges'],
 [t('Если возникла проблема','Мәселе туындаса'),t('В принятом или завершённом обмене откройте спор и опишите проблему. До решения администратора получение подтвердить нельзя. Оба участника могут дать объяснения в переписке. Администратор запишет решение; завершённую передачу книг он не откатывает.','Қабылданған немесе аяқталған айырбаста дау ашып, мәселені сипаттаңыз. Әкімші шешіміне дейін алуды растау тоқтатылады. Екі тарап хатта түсініктеме бере алады. Әкімші шешімді жазады, аяқталған табыстауды кері қайтармайды.'),'/exchanges'],
 [t('Подтвердите получение','Алғаныңызды растаңыз'),t('После встречи каждый участник отдельно нажимает «Я получил(а) книгу». После двух подтверждений обмен завершится, в паспорте появится запись и можно будет оставить отзыв.','Кездесуден кейін әр қатысушы «Кітапты алдым» түймесін басады. Екі растаудан кейін айырбас аяқталып, паспортқа жазба қосылады және пікір қалдыруға болады.'),'/exchanges']
 ].map(([name,body,url])=>'<li><h2>'+link(url,name)+'</h2><p>'+body+'</p></li>').join('')+'</ol>'
}
document.querySelector('footer').innerHTML='<a href="/">'+library+'</a><span>'+t('Истории продолжаются вместе с вами.','Кітап тарихы сізбен жалғасады.')+'</span><a href="/guide">'+labels['/guide']+'</a>'
start().catch(e=>{notice(e);if(!main.textContent.trim())main.innerHTML=title(t('Не удалось загрузить страницу','Бет жүктелмеді'))+'<p>'+esc(e.message)+'</p><a class="btn" href="/">'+t('На главную','Басты бетке')+'</a>'})




