"""Exchange conversations, moderation and persistent notifications."""
from datetime import datetime, timedelta, timezone
from contextlib import asynccontextmanager
import asyncio
import logging
from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, update, text, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session


def now():
    return datetime.now(timezone.utc).isoformat()


class Base(DeclarativeBase):
    pass


class Message(Base):
    __tablename__ = 'exchange_messages'
    id: Mapped[int] = mapped_column(primary_key=True)
    exchange: Mapped[int] = mapped_column(index=True)
    author: Mapped[str]
    body: Mapped[str]
    created: Mapped[str] = mapped_column(default=now)


class Dispute(Base):
    __tablename__ = 'exchange_disputes'
    id: Mapped[int] = mapped_column(primary_key=True)
    exchange: Mapped[int] = mapped_column(index=True)
    author: Mapped[str]
    reason: Mapped[str]
    status: Mapped[str] = mapped_column(default='open')
    decision: Mapped[str] = mapped_column(default='')
    moderator: Mapped[str] = mapped_column(default='')
    created: Mapped[str] = mapped_column(default=now)
    resolved: Mapped[str] = mapped_column(default='')


class Notification(Base):
    __tablename__ = 'notifications'
    id: Mapped[int] = mapped_column(primary_key=True)
    recipient: Mapped[str] = mapped_column(index=True)
    kind: Mapped[str]
    exchange: Mapped[int | None]
    detail: Mapped[str] = mapped_column(default='')
    seen: Mapped[bool] = mapped_column(default=False)
    created: Mapped[str] = mapped_column(default=now)


class Audit(Base):
    __tablename__ = 'moderation_log'
    id: Mapped[int] = mapped_column(primary_key=True)
    actor: Mapped[str]
    action: Mapped[str]
    target: Mapped[str]
    reason: Mapped[str]
    created: Mapped[str] = mapped_column(default=now)


class Restriction(Base):
    __tablename__ = 'account_restrictions'
    name: Mapped[str] = mapped_column(primary_key=True)
    until: Mapped[str]
    reason: Mapped[str]


class Deadline(Base):
    __tablename__ = 'exchange_deadlines'
    exchange: Mapped[int] = mapped_column(primary_key=True)
    expires: Mapped[str]


class TextInput(BaseModel):
    body: str = Field(min_length=3, max_length=2000)


class Resolution(TextInput):
    action: str = Field(pattern='^(resume|cancel)$')


class RestrictionInput(TextInput):
    days: int = Field(ge=0, le=90)


def row(value):
    return {c.name: getattr(value, c.name) for c in value.__table__.columns}


def install(app, engine, Book, Offer, Transfer, Account, member, admin, session):
    Base.metadata.create_all(engine)

    def clean(value):
        value = value.strip()
        if len(value) < 3:
            raise HTTPException(422, 'Введите не менее трёх символов')
        return value

    def lock(s, i):
        s.execute(text('UPDATE transfers SET id=id WHERE id=:id'), {'id': i})

    def access(s, i, a):
        offer, transfer = s.get(Offer, i), s.get(Transfer, i)
        if not offer or not transfer:
            raise HTTPException(404, 'Обмен не найден')
        if a.role != 'admin' and a.name not in (offer.requester, transfer.receiver):
            raise HTTPException(403, 'Переписка доступна только участникам обмена')
        return offer, transfer

    def notify(s, i, kind, detail='', exclude=None):
        offer, transfer = s.get(Offer, i), s.get(Transfer, i)
        for name in {offer.requester, transfer.receiver} - {exclude}:
            s.add(Notification(recipient=name, kind=kind, exchange=i, detail=detail))

    def event(s, i, kind, detail='', actor=None):
        notify(s, i, kind, detail, actor)
        if kind == 'proposal':
            s.add(Deadline(exchange=i, expires=(datetime.now(timezone.utc)+timedelta(days=7)).isoformat()))
        if kind == 'cancel':
            s.add(Audit(actor=actor, action='cancel', target=str(i), reason=detail))
            for dispute in s.scalars(select(Dispute).where(Dispute.exchange==i, Dispute.status=='open')):
                dispute.status, dispute.decision, dispute.moderator, dispute.resolved = 'cancel', detail, actor, now()

    def allowed(s, a):
        restriction = s.get(Restriction, a.name)
        if restriction and restriction.until > now():
            raise HTTPException(403, 'Аккаунт временно ограничен до '+restriction.until[:10]+'. '+restriction.reason)

    def no_dispute(s, i):
        if s.scalar(select(Dispute.id).where(Dispute.exchange==i, Dispute.status=='open')):
            raise HTTPException(409, 'Обмен приостановлен до решения спора')

    def release(s, offer, transfer):
        for book_id in filter(None, [offer.book_id, transfer.other]):
            book = s.get(Book, book_id)
            if book and book.status == 'pending':
                book.status = 'available'

    def expire():
        with Session(engine) as s:
            s.execute(text('UPDATE exchange_deadlines SET exchange=exchange WHERE 0'))
            for deadline in s.scalars(select(Deadline).where(Deadline.expires <= now())):
                offer, transfer = s.get(Offer, deadline.exchange), s.get(Transfer, deadline.exchange)
                if offer and transfer and offer.status == 'pending':
                    release(s, offer, transfer)
                    offer.status = 'expired'
                    notify(s, offer.id, 'expired')
            s.commit()

    # Existing proposals receive a full seven days during migration.
    with Session(engine) as s:
        for i in s.scalars(select(Offer.id).where(Offer.status=='pending')):
            if not s.get(Deadline, i):
                s.add(Deadline(exchange=i, expires=(datetime.now(timezone.utc)+timedelta(days=7)).isoformat()))
        s.commit()

    previous_lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def lifespan(application):
        async def worker():
            while True:
                try:
                    await asyncio.to_thread(expire)
                except Exception:
                    logging.getLogger(__name__).exception('Proposal expiration failed; retrying in 30 seconds')
                await asyncio.sleep(30)
        async with previous_lifespan(application):
            task = asyncio.create_task(worker())
            try:
                yield
            finally:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
    app.router.lifespan_context = lifespan

    @app.get('/api/exchanges/{i}/room')
    def room(i: int, a=Depends(member), s=Depends(session)):
        o, tr = access(s, i, a)
        d = s.get(Deadline, i)
        return dict(id=i, title=s.get(Book,o.book_id).title, offer=o.offer, message=o.message,
                    requester=o.requester, owner=tr.receiver, status=o.status,
                    expires=d.expires if d and o.status=='pending' else None,
                    messages=[row(m) for m in s.scalars(select(Message).where(Message.exchange==i).order_by(Message.id))],
                    disputes=[row(d) for d in s.scalars(select(Dispute).where(Dispute.exchange==i).order_by(Dispute.id))])

    @app.post('/api/exchanges/{i}/messages', status_code=201)
    def message(i: int, data: TextInput, a=Depends(member), s=Depends(session)):
        lock(s,i)
        access(s,i,a)
        item = Message(exchange=i,author=a.name,body=clean(data.body))
        s.add(item)
        notify(s,i,'message',exclude=a.name)
        s.commit()
        return row(item)

    @app.post('/api/exchanges/{i}/disputes', status_code=201)
    def dispute(i: int, data: TextInput, a=Depends(member), s=Depends(session)):
        lock(s,i)
        o,tr = access(s,i,a)
        if a.name not in (o.requester,tr.receiver) or o.status not in ('accepted','completed'):
            raise HTTPException(409,'Спор можно открыть по принятому или завершённому обмену')
        no_dispute(s,i)
        item=Dispute(exchange=i,author=a.name,reason=clean(data.body))
        s.add(item)
        notify(s,i,'dispute')
        for name in s.scalars(select(Account.name).where(Account.role=='admin')):
            s.add(Notification(recipient=name,kind='dispute',exchange=i))
        s.commit()
        return row(item)

    @app.get('/api/notifications')
    def notifications(a=Depends(member),s=Depends(session),page:int=Query(1,ge=1)):
        restriction=s.get(Restriction,a.name)
        return dict(items=[row(n) for n in s.scalars(select(Notification).where(Notification.recipient==a.name).order_by(Notification.id.desc()).offset((page-1)*30).limit(30))],
                    unread=s.scalar(select(func.count()).select_from(Notification).where(Notification.recipient==a.name,Notification.seen==False)),
                    restriction=row(restriction) if restriction and restriction.until>now() else None)

    @app.post('/api/notifications/read')
    def read_notifications(a=Depends(member),s=Depends(session)):
        s.execute(update(Notification).where(Notification.recipient==a.name).values(seen=True))
        s.commit()
        return {'ok':True}

    @app.get('/api/admin/moderation')
    def moderation(a=Depends(admin),s=Depends(session),page:int=Query(1,ge=1)):
        return dict(disputes=[row(d) for d in s.scalars(select(Dispute).order_by((Dispute.status=='open').desc(),Dispute.id.desc()).offset((page-1)*30).limit(30))],
                    audit=[row(v) for v in s.scalars(select(Audit).order_by(Audit.id.desc()).offset((page-1)*30).limit(30))],
                    restrictions=[row(r) for r in s.scalars(select(Restriction).where(Restriction.until>now()))])

    @app.post('/api/admin/disputes/{i}/resolve')
    def resolve(i:int,data:Resolution,a=Depends(admin),s=Depends(session)):
        s.execute(text('UPDATE exchange_disputes SET id=id WHERE id=:id'),{'id':i})
        d=s.get(Dispute,i)
        if not d or d.status!='open':
            raise HTTPException(409,'Спор уже закрыт или не найден')
        o,tr=access(s,d.exchange,a)
        if data.action=='cancel':
            if o.status!='accepted':
                raise HTTPException(409,'Завершённый обмен нельзя отменить. Зафиксируйте решение без отмены')
            release(s,o,tr)
            o.status='rejected'
        d.status,d.decision,d.moderator,d.resolved=data.action,clean(data.body),a.name,now()
        s.add(Audit(actor=a.name,action='dispute_'+data.action,target=str(d.exchange),reason=d.decision))
        notify(s,d.exchange,'resolution',d.decision)
        s.commit()
        return row(d)

    @app.put('/api/admin/restrictions/{name}')
    def restrict(name:str,data:RestrictionInput,a=Depends(admin),s=Depends(session)):
        target=s.get(Account,name)
        if not target or target.role=='admin':
            raise HTTPException(409,'Выберите существующий аккаунт читателя')
        reason=clean(data.body)
        until=(datetime.now(timezone.utc)+timedelta(days=data.days)).isoformat()
        s.merge(Restriction(name=name,until=until,reason=reason))
        s.add(Audit(actor=a.name,action='restrict' if data.days else 'unrestrict',target=name,reason=reason))
        s.add(Notification(recipient=name,kind='restriction' if data.days else 'unrestriction',exchange=None,detail=reason))
        s.commit()
        return {'until':until}

    return event, allowed, no_dispute, expire
