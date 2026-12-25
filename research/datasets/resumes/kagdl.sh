#!/usr/bin/env bash
# anonymous Kaggle public downloads -> work/datasets/resumes/kaggle/<owner>_<slug>.zip, unzipped into dirs
cd ~/internships/work/datasets/resumes/kaggle
for s in "$@"; do n=${s//\//__}; [ -d $n ] && continue
  curl -sL -A "Mozilla/5.0" -o $n.zip -w "$s %{http_code} %{size_download}\n" "https://www.kaggle.com/api/v1/datasets/download/$s"
  mkdir -p $n && (cd $n && unzip -qo ../$n.zip 2>/dev/null || echo "  not zip: $s")
done
