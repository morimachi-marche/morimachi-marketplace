#!/usr/bin/env bash
# 一時的なスクリプト(Issue #494)。原因を確かめたら消す。
# CI で Supabase の起動が「failed to bind host port ... address already in use」で失敗する原因を確かめる。
#
# 確かめること: 外向きの接続が、送信元のポートとして Supabase のポート(supabase/config.toml の 54320〜54329)を
# 使っていると、起動が失敗するか。使っているプロセスは何か。いつまで使い続けるか。
#
# やり方: Linux が外向きの接続に自動で割り当てるポートの範囲(ip_local_port_range)を、Supabase のポートの
# 近くに狭めて、npx supabase start を動かす。範囲を狭めるのは、まれにしか起きない重なりを、起きやすくするためである。
#
# 引数:
#   off: 何も足さずに起動する。同じ失敗が起きることと、ポートを使っているプロセスを確かめる。
#   on:  Supabase のポートを、自動の割り当てから外して(ip_local_reserved_ports)起動する。失敗しないことを確かめる。
set -uo pipefail

if [ "$#" -ne 1 ] || { [ "$1" != "off" ] && [ "$1" != "on" ]; }; then
  echo "::error::使い方: bash scripts/ci-supabase-port-check.sh <off|on>"
  exit 1
fi
reserve="$1"
exclude="studio,postgres-meta,imgproxy,mailpit,realtime,edge-runtime,logflare,vector,supavisor"
supabase_ports="54320-54329"
port_filter="sport >= :54320 and sport <= :54329"
max_cycles=5

# Supabase のポートを送信元に使っている接続を出す。待ち受けと、同じ機械の中の接続(起動したあとの Supabase への接続)は除く。
outbound_on_supabase_ports() {
  sudo ss -H -tnpo state connected "$port_filter" | grep -v -E '(127\.0\.0\.1|\[::1\]|::ffff:127\.)' || true
}

echo "::group::機械の状態"
uname -r
docker version --format 'Docker {{.Server.Version}}'
echo "ip_local_port_range: $(sysctl -n net.ipv4.ip_local_port_range)"
echo "ip_local_reserved_ports: $(sysctl -n net.ipv4.ip_local_reserved_ports)"
echo "今ある外向きの接続:"
sudo ss -H -tnp state connected || true
echo "::endgroup::"

if [ "$reserve" = "on" ]; then
  current="$(sysctl -n net.ipv4.ip_local_reserved_ports)"
  if [ -n "$current" ]; then
    sudo sysctl -w net.ipv4.ip_local_reserved_ports="${current},${supabase_ports}"
  else
    sudo sysctl -w net.ipv4.ip_local_reserved_ports="${supabase_ports}"
  fi
fi
sudo sysctl -w net.ipv4.ip_local_port_range="54300 54349"

bind_failures=0
other_failures=0
for cycle in $(seq 1 "$max_cycles"); do
  echo "::group::${cycle}回目の起動"
  # 起動の間、0.2秒ごとに、Supabase のポートを使っている外向きの接続を記録する(変わったときだけ書く)。
  : > sampler.log
  (
    previous=""
    while true; do
      now="$(outbound_on_supabase_ports)"
      if [ "$now" != "$previous" ]; then
        printf '%s\n%s\n' "--- $(date -u +%H:%M:%S.%3N)" "${now:-(なし)}" >> sampler.log
        previous="$now"
      fi
      sleep 0.2
    done
  ) &
  sampler_pid=$!

  npx supabase start -x "$exclude" > start.log 2>&1
  status=$?
  kill "$sampler_pid" 2> /dev/null
  wait "$sampler_pid" 2> /dev/null
  grep -v -E '(Pulling fs layer|Pull complete|Waiting|Verifying Checksum|Download complete|Already exists|Downloading|Extracting)' start.log
  echo "npx supabase start の終了コード: $status($(date -u +%H:%M:%S))"
  echo "::endgroup::"

  echo "::group::${cycle}回目の起動の間に、Supabase のポートを使っていた外向きの接続"
  cat sampler.log
  echo "::endgroup::"

  if [ "$status" -ne 0 ]; then
    if grep -q "address already in use" start.log; then
      bind_failures=$((bind_failures + 1))
      echo "::warning::${cycle}回目の起動で、ポートの重なりの失敗が起きました(${reserve})。"
      echo "::group::失敗の直後に、Supabase のポートを使っているもの(すべて)"
      sudo ss -H -tanpe "$port_filter" || true
      echo "::endgroup::"
      echo "::group::ポートが空くまでの時間"
      started="$(date +%s)"
      while [ -n "$(outbound_on_supabase_ports)" ] && [ $(($(date +%s) - started)) -lt 300 ]; do
        echo "--- 失敗から $(($(date +%s) - started)) 秒"
        outbound_on_supabase_ports
        sleep 5
      done
      echo "失敗から $(($(date +%s) - started)) 秒で、確かめを終えました。残っている接続: $(outbound_on_supabase_ports | wc -l)"
      echo "::endgroup::"
    else
      other_failures=$((other_failures + 1))
      echo "::warning::${cycle}回目の起動が、ポートの重なりではない理由で失敗しました。"
    fi
  fi

  npx supabase stop --no-backup > /dev/null 2>&1 || true
  if [ "$reserve" = "off" ] && [ "$bind_failures" -gt 0 ]; then
    break
  fi
  # 次の回も、イメージのダウンロードから行う。
  docker system prune --all --force --volumes > /dev/null
done

echo "ポートの重なりの失敗: ${bind_failures}回。ほかの失敗: ${other_failures}回。"
if [ "$reserve" = "off" ] && [ "$bind_failures" -eq 0 ]; then
  echo "::error::${max_cycles}回の起動で、ポートの重なりの失敗が起きませんでした。"
  exit 1
fi
if [ "$reserve" = "on" ] && [ $((bind_failures + other_failures)) -gt 0 ]; then
  echo "::error::ポートを自動の割り当てから外しても、起動に失敗しました。"
  exit 1
fi
