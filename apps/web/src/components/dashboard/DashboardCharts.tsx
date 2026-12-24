'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactNumber } from '@/lib/format';

export function PerformanceChart({ data, mode }: { data: any[]; mode: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      {mode === 'engagement_rate' ? (
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="erGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#285a49" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#285a49" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3ec" />
          <XAxis dataKey="date" stroke="#748379" fontSize={11} tickLine={false} />
          <YAxis
            stroke="#748379"
            fontSize={11}
            tickLine={false}
            tickFormatter={(val) => `${val}%`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #e3e8e1',
              fontSize: '12px',
              color: '#1b3026',
            }}
            formatter={(value: any) => [`${value}% ER`, 'Post Engagement']}
            labelFormatter={(label, items) => {
              const item = items?.[0]?.payload;
              return item ? `${label} - ${item.caption}` : label;
            }}
          />
          <Area
            type="monotone"
            dataKey="erRate"
            name="Engagement Rate"
            stroke="#285a49"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#erGrad)"
          />
        </AreaChart>
      ) : mode === 'absolute' ? (
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="likeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#20372d" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#20372d" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3ec" />
          <XAxis dataKey="date" stroke="#748379" fontSize={11} tickLine={false} />
          <YAxis
            stroke="#748379"
            fontSize={11}
            tickLine={false}
            tickFormatter={formatCompactNumber}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #e3e8e1',
              fontSize: '12px',
              color: '#1b3026',
            }}
            formatter={(value: any, name: any) => [
              formatCompactNumber(Number(value)),
              name === 'likes' ? 'Likes' : 'Comments',
            ]}
            labelFormatter={(label, items) => {
              const item = items?.[0]?.payload;
              return item ? `${label} - ${item.caption}` : label;
            }}
          />
          <Area
            type="monotone"
            dataKey="likes"
            name="likes"
            stroke="#20372d"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#likeGrad)"
          />
          <Area
            type="monotone"
            dataKey="comments"
            name="comments"
            stroke="#347761"
            strokeWidth={1.5}
            fill="none"
          />
        </AreaChart>
      ) : (
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="reachGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#285a49" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#285a49" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3ec" />
          <XAxis dataKey="date" stroke="#748379" fontSize={11} tickLine={false} />
          <YAxis
            stroke="#748379"
            fontSize={11}
            tickLine={false}
            tickFormatter={formatCompactNumber}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #e3e8e1',
              fontSize: '12px',
              color: '#1b3026',
            }}
            formatter={(value: any) => [formatCompactNumber(Number(value)), 'Estimated Reach']}
            labelFormatter={(label, items) => {
              const item = items?.[0]?.payload;
              return item ? `${label} - ${item.caption}` : label;
            }}
          />
          <Area
            type="monotone"
            dataKey="reach"
            name="Reach"
            stroke="#285a49"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#reachGrad)"
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}

export function AudienceChart({ data }: { data: any[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3ec" />
        <XAxis dataKey="ageRange" stroke="#748379" fontSize={11} tickLine={false} />
        <YAxis stroke="#748379" fontSize={11} tickLine={false} tickFormatter={(v) => `${v}%`} />
        <Tooltip
          contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e3e8e1', fontSize: '12px', color: '#1b3026' }}
          formatter={(val: any, name: any) => [`${val}%`, name === 'male' ? 'Male' : name === 'female' ? 'Female' : 'Other']}
        />
        <Bar dataKey="male" name="male" fill="#285a49" radius={[4, 4, 0, 0]} />
        <Bar dataKey="female" name="female" fill="#66927d" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
