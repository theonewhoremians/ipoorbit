'use client';

import {ChevronLeft,ChevronRight} from 'lucide-react';
import type {IPO} from '../../lib/ipos';

type EventType='open'|'close'|'listing';
type CalendarEvent={ipo:IPO;date:string;type:EventType;label:string};
type Props={ipos:IPO[];month:string;onMonthChange:(delta:number)=>void;onSelect:(ipo:IPO)=>void};

export default function IPOCalendar({ipos,month,onMonthChange,onSelect}:Props){
 const firstDay=new Date(month+'-01').getDay();
 const daysInMonth=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
 const monthLabel=new Date(month+'-01').toLocaleDateString('en-IN',{month:'long',year:'numeric'});

 return <>
  <div className="calendar-head">
   <button className="icon-button" aria-label="Previous month" onClick={()=>onMonthChange(-1)}><ChevronLeft size={18}/></button>
   <h3>{monthLabel}</h3>
   <button className="icon-button" aria-label="Next month" onClick={()=>onMonthChange(1)}><ChevronRight size={18}/></button>
  </div>
  <div className="calendar-legend" aria-label="IPO calendar event colors">
   <span className="calendar-key key-open"><i/> Opens</span>
   <span className="calendar-key key-close"><i/> Closes</span>
   <span className="calendar-key key-listing"><i/> Listing</span>
  </div>
  <div className="calendar-grid">
   {['SUN','MON','TUE','WED','THU','FRI','SAT'].map(day=><div className="weekday" key={day}>{day}</div>)}
   {Array.from({length:firstDay},(_,index)=><div className="calendar-cell blank" key={'blank-'+index}/>)}
   {Array.from({length:daysInMonth},(_,index)=>{
    const date=month+'-'+String(index+1).padStart(2,'0');
    const events:CalendarEvent[]=ipos.flatMap(ipo=>[
     {ipo,date:ipo.open,type:'open' as const,label:'Opens'},
     {ipo,date:ipo.close,type:'close' as const,label:'Closes'},
     {ipo,date:ipo.listing||'',type:'listing' as const,label:'Listing'}
    ]).filter(event=>event.date===date);
    return <div className="calendar-cell" key={date}>
     <span>{index+1}</span>
     {events.map(event=><button key={event.ipo.id+'-'+event.type} title={`${event.label}: ${event.ipo.name}`} aria-label={`${event.label}: ${event.ipo.name}`} onClick={()=>onSelect(event.ipo)} className={`calendar-event event-${event.type}`}>
      <span className="event-type">{event.label}</span>
      <span className="event-name">{event.ipo.name}</span>
     </button>)}
    </div>;
   })}
  </div>
 </>;
}
