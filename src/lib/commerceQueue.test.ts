import { CommerceQueue, CommerceRejectedError, type CommerceRequest } from './commerceQueue';
const request: CommerceRequest = { action: 'buy', id: 'retry-token', payload: { owner_id: 'alice', id: 'offer', quantity: 10 } };
function setup(send = jest.fn<Promise<unknown>, [CommerceRequest]>().mockResolvedValue({})) {
  const rows = new Map<string,string>();
  const storage = { getItem: jest.fn(async (key:string) => rows.get(key) ?? null),
    setItem: jest.fn(async (key:string,value:string) => { rows.set(key,value); }), removeItem: jest.fn(async (key:string) => { rows.delete(key); }) };
  return { rows, storage, send, queue: new CommerceQueue(storage,send) };
}
describe('durable commerce commands', () => {
  test('records token before network and clears only after confirmation', async () => {
    const { queue, storage, send } = setup(); await queue.execute('alice',request);
    expect(storage.setItem.mock.invocationCallOrder[0]).toBeLessThan(send.mock.invocationCallOrder[0]);
    expect(await queue.pending('alice')).toBeNull();
  });
  test('timeout survives a fresh queue and reuses the exact request', async () => {
    const { queue, storage, send } = setup(jest.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({}));
    await expect(queue.execute('alice',request)).rejects.toThrow('timeout');
    const restarted = new CommerceQueue(storage,send); await restarted.execute('alice');
    expect(send.mock.calls).toEqual([[request],[request]]); expect(await restarted.pending('alice')).toBeNull();
  });
  test('ambiguous outcome blocks a different action', async () => {
    const { queue, send } = setup(jest.fn().mockRejectedValue(new Error('timeout')));
    await expect(queue.execute('alice',request)).rejects.toThrow();
    await expect(queue.execute('alice',{ ...request,id:'other' })).rejects.toThrow('pending operation'); expect(send).toHaveBeenCalledTimes(1);
  });
  test('server rejection releases queue without resubmitting', async () => {
    const { queue } = setup(jest.fn().mockRejectedValue(new CommerceRejectedError('Sold out')));
    await expect(queue.execute('alice',request)).rejects.toThrow('Sold out'); expect(await queue.pending('alice')).toBeNull();
  });
  test('storage failure prevents sending a purchase', async () => {
    const { queue,storage,send } = setup(); storage.setItem.mockRejectedValueOnce(new Error('Disk full'));
    await expect(queue.execute('alice',request)).rejects.toThrow('Disk full'); expect(send).not.toHaveBeenCalled();
  });
  test('pending operations are owner scoped', async () => {
    const { queue,send } = setup(jest.fn().mockRejectedValue(new Error('timeout')));
    await expect(queue.execute('alice',request)).rejects.toThrow(); expect(await queue.pending('bob')).toBeNull();
    await expect(queue.execute('bob',request)).rejects.toThrow('account changed'); expect(send).toHaveBeenCalledTimes(1);
  });
  test('double tap cannot submit twice', async () => {
    let finish!: () => void;
    const { queue,send } = setup(jest.fn<Promise<unknown>, [CommerceRequest]>(() => new Promise(resolve => { finish = () => resolve({}); })));
    const first = queue.execute('alice',request);
    await expect(queue.execute('alice',request)).rejects.toThrow('already being confirmed');
    await new Promise(resolve => setTimeout(resolve,0)); finish(); await first; expect(send).toHaveBeenCalledTimes(1);
  });
});
