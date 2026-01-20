import React, { useState } from 'react';
import { LogEntry } from '../services/storage';

interface Props {
  logs: LogEntry[];
  onClear: () => void;
}

const statusColors: Record<LogEntry['status'], string> = {
  sent: 'bg-gray-100 text-gray-800',
  success: 'bg-green-100 text-green-800',
  deny: 'bg-red-100 text-red-800',
  ignored: 'bg-gray-100 text-gray-600',
  error: 'bg-yellow-100 text-yellow-800',
};

const statusLabels: Record<LogEntry['status'], string> = {
  sent: 'Изпратено',
  success: 'Успех',
  deny: 'Отказано',
  ignored: 'Игнорирано',
  error: 'Грешка',
};

export default function LogViewer({ logs, onClear }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('bg-BG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center">
          <h2 className="text-xl font-semibold text-gray-900">Логове</h2>
          <button
            onClick={onClear}
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors text-sm"
          >
            Изтрий всички
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            Няма логове. Сканирайте карта, за да видите логове тук.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Време
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    UID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Device ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Статус
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    HTTP
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Съобщение
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Действия
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {logs.map((log) => (
                  <React.Fragment key={log.id}>
                    <tr
                      className={`hover:bg-gray-50 ${
                        log.status === 'success'
                          ? 'bg-green-50'
                          : log.status === 'deny'
                          ? 'bg-red-50'
                          : log.status === 'error'
                          ? 'bg-yellow-50'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {formatTimestamp(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-mono text-gray-900">
                        {log.uid}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {log.device_id || '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${statusColors[log.status]}`}
                        >
                          {statusLabels[log.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {log.httpStatus || '-'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900 max-w-md truncate">
                        {log.responseMessage || '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm">
                        {log.rawResponse && (
                          <button
                            onClick={() => toggleExpand(log.id)}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            {expandedId === log.id ? 'Скрий' : 'Детайли'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === log.id && log.rawResponse && (
                      <tr>
                        <td colSpan={7} className="px-4 py-3 bg-gray-50">
                          <div className="space-y-2">
                            <div>
                              <p className="text-xs font-medium text-gray-700 mb-1">
                                Raw Response:
                              </p>
                              <pre className="text-xs bg-gray-100 p-3 rounded overflow-x-auto font-mono">
                                {log.rawResponse}
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
